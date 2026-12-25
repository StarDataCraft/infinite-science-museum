/** Multi-armed bandits: four strategies, three kinds of world, seeded and paired across strategies. */
import { choice, int, list, num, type ConfigOf } from '../engine/params';
import { Rng } from '../engine/rng';
import type { Job } from '../engine/run';
import { summarize, t95, type Summary } from '../engine/stats';

export const ALGOS = ['greedy', 'egreedy', 'ucb', 'thompson'] as const;
export type Algo = (typeof ALGOS)[number];
export const WORLDS = ['steady', 'flip', 'drift'] as const;
export type World = (typeof WORLDS)[number];

export const banditSpecs = {
  means: list(0, 1, 2, 8, [0.35, 0.5, 0.65, 0.45]),
  reward: choice(['bernoulli', 'gaussian'] as const, 'bernoulli'),
  sigma: num(0.05, 1, 0.05, 0.3),
  world: choice(WORLDS, 'steady'),
  /** Fraction of the run at which a `flip` world turns upside down. */
  flipAt: num(0.1, 0.9, 0.05, 0.5),
  /** Per-step standard deviation of each mean in a `drift` world. */
  driftSd: num(0, 0.1, 0.001, 0.01),
  horizon: int(20, 5000, 500),
  algo: choice(ALGOS, 'greedy'),
  epsilon: num(0, 1, 0.01, 0.1),
  c: num(0, 5, 0.01, 1.41),
  /** Memory: how much an old observation still counts one step later. 1 never forgets. */
  memory: num(0.8, 1, 0.001, 1),
  /** Imaginary perfect rewards (value 1) given to every arm at the start. 0 = none. */
  optimism: num(0, 50, 1, 0),
  runs: int(2, 1000, 200),
  seed: int(0, 999999, 1),
} as const;
export type BanditConfig = ConfigOf<typeof banditSpecs>;

const WORLD_STREAM = 1, AGENT_STREAM = 2;

export interface WorldTable { K: number; T: number; mean: Float64Array; reward: Float64Array; best: Float64Array }

/** Upside-down mean: the best arm becomes the worst and vice versa. */
export const flipped = (m: number, lo: number, hi: number) => lo + hi - m;
const reflect = (x: number) => { let y = Math.abs(x) % 2; if (y > 1) y = 2 - y; return y; };

/**
 * All rewards are drawn in advance, for every arm at every step, from the seed alone.
 * Every strategy with this seed therefore meets exactly the same luck (common random numbers).
 */
export function makeWorld(c: BanditConfig, seed: number): WorldTable {
  const K = c.means.length, T = c.horizon, rng = new Rng(seed, WORLD_STREAM);
  const mean = new Float64Array(T * K), reward = new Float64Array(T * K), best = new Float64Array(T);
  const lo = Math.min(...c.means), hi = Math.max(...c.means), cut = Math.round(T * c.flipAt), cur = c.means.slice();
  for (let t = 0; t < T; t++) {
    let b = -Infinity;
    for (let k = 0; k < K; k++) {
      if (c.world === 'drift' && t > 0) cur[k] = reflect(cur[k] + c.driftSd * rng.normal());
      const m = c.world === 'flip' && t >= cut ? flipped(c.means[k], lo, hi) : cur[k];
      mean[t * K + k] = m;
      reward[t * K + k] = c.reward === 'bernoulli' ? (rng.next() < m ? 1 : 0) : m + c.sigma * rng.normal();
      if (m > b) b = m;
    }
    best[t] = b;
  }
  return { K, T, mean, reward, best };
}

/** What a strategy believes: discounted number of pulls and discounted sum of rewards per arm. */
export interface Beliefs { n: number[]; s: number[] }

export class Agent {
  n: number[];
  s: number[];
  private order: number[];
  private rng: Rng;
  constructor(private c: BanditConfig, readonly algo: Algo, seed: number) {
    const K = c.means.length;
    this.rng = new Rng(seed, AGENT_STREAM);
    this.n = new Array(K).fill(0);
    this.s = new Array(K).fill(0);
    this.order = this.rng.shuffle([...Array(K).keys()]);
  }

  /** Estimated value, including any optimistic imaginary rewards of 1. */
  value(k: number) {
    const w = this.c.optimism;
    return this.n[k] + w > 0 ? (this.s[k] + w) / (this.n[k] + w) : NaN;
  }
  /** Width added by UCB. With σ = ½ this is c·√(ln t / n); c = √2 is UCB1 (Auer et al. 2002). */
  bonus(k: number) {
    const t = this.n.reduce((a, b) => a + b, 0), sub = this.c.reward === 'gaussian' ? this.c.sigma : 0.5;
    return this.n[k] > 0 ? this.c.c * 2 * sub * Math.sqrt(Math.log(Math.max(t, 1)) / this.n[k]) : Infinity;
  }
  /** Posterior parameters: Beta(a, b), or Normal(a = mean, b = sd). Priors: Beta(1,1); Normal(0.5, 1). */
  posterior(k: number): [number, number] {
    const w = this.c.optimism;
    if (this.c.reward === 'bernoulli') return [1 + w + this.s[k], 1 + Math.max(0, this.n[k] - this.s[k])];
    const pr = 1 / this.c.sigma ** 2, v = 1 / (1 + pr * (this.n[k] + w));
    return [v * (0.5 + pr * (this.s[k] + w)), Math.sqrt(v)];
  }

  private argmax(f: (k: number) => number) {
    let b = -Infinity, ties: number[] = [];
    for (let k = 0; k < this.n.length; k++) {
      const v = f(k);
      if (v > b + 1e-12) { b = v; ties = [k]; } else if (Math.abs(v - b) <= 1e-12) ties.push(k);
    }
    return ties.length > 1 ? ties[this.rng.int(ties.length)] : ties[0];
  }

  choose(): number {
    if (this.algo === 'thompson')
      return this.argmax((k) => { const [a, b] = this.posterior(k); return this.c.reward === 'bernoulli' ? this.rng.beta(a, b) : a + b * this.rng.normal(); });
    // Untried arms come first, in random order, unless optimism already supplies an opinion.
    if (this.algo === 'ucb' || this.c.optimism === 0) {
      const u = this.order.find((k) => this.n[k] === 0);
      if (u !== undefined) return u;
    }
    if (this.algo === 'ucb') return this.argmax((k) => this.value(k) + this.bonus(k));
    if (this.algo === 'egreedy' && this.rng.next() < this.c.epsilon) return this.rng.int(this.n.length);
    return this.argmax((k) => this.value(k));
  }

  update(k: number, r: number) {
    const g = this.c.memory;
    if (g < 1) for (let i = 0; i < this.n.length; i++) { this.n[i] *= g; this.s[i] *= g; }
    this.n[k] += 1;
    this.s[k] += r;
  }
}

export interface Episode { action: Uint8Array; reward: Float64Array; cumReward: Float64Array; cumRegret: Float64Array }

/**
 * Regret here is pseudo-regret: Σ (best mean at step t − mean of the chosen arm at step t).
 * In a steady world that is the textbook quantity; in a changing world it is *dynamic* regret,
 * a stricter yardstick that compares against always knowing the current best arm.
 */
export function playEpisode(c: BanditConfig, algo: Algo, w: WorldTable, seed: number): Episode {
  const { K, T } = w, a = new Agent(c, algo, seed);
  const action = new Uint8Array(T), reward = new Float64Array(T), cumReward = new Float64Array(T), cumRegret = new Float64Array(T);
  let R = 0, G = 0;
  for (let t = 0; t < T; t++) {
    const k = a.choose(), r = w.reward[t * K + k];
    a.update(k, r);
    action[t] = k; reward[t] = r;
    cumReward[t] = R += r;
    cumRegret[t] = G += w.best[t] - w.mean[t * K + k];
  }
  return { action, reward, cumReward, cumRegret };
}

export interface Trials {
  steps: number[];
  seeds: number[];
  algos: Algo[];
  regret: Record<Algo, { mean: number[]; half: number[] }>;
  reward: Record<Algo, { mean: number[]; half: number[] }>;
  final: Record<Algo, { regret: number[]; reward: number[] }>;
}

/** Same seeds for every strategy, so differences between strategies are paired. */
export function* trialsJob(c: BanditConfig, algos: readonly Algo[] = ALGOS): Job<Trials> {
  const T = c.horizon, m = Math.min(100, T), steps = Array.from({ length: m }, (_, i) => Math.round(((i + 1) * T) / m));
  const seeds = Array.from({ length: c.runs }, (_, i) => c.seed + i);
  const blank = <V,>(f: () => V) => Object.fromEntries(ALGOS.map((a) => [a, f()])) as Record<Algo, V>;
  const acc = blank(() => ({ g: new Float64Array(m), g2: new Float64Array(m), r: new Float64Array(m), r2: new Float64Array(m) }));
  const final = blank(() => ({ regret: [] as number[], reward: [] as number[] }));
  for (let i = 0; i < seeds.length; i++) {
    const w = makeWorld(c, seeds[i]);
    for (const al of algos) {
      const e = playEpisode(c, al, w, seeds[i]), A = acc[al];
      for (let j = 0; j < m; j++) {
        const g = e.cumRegret[steps[j] - 1], r = e.cumReward[steps[j] - 1];
        A.g[j] += g; A.g2[j] += g * g; A.r[j] += r; A.r2[j] += r * r;
      }
      final[al].regret.push(e.cumRegret[T - 1]); final[al].reward.push(e.cumReward[T - 1]);
    }
    yield (i + 1) / seeds.length;
  }
  const n = seeds.length;
  const curve = (s: Float64Array, s2: Float64Array) => ({
    mean: Array.from(s, (x) => x / n),
    half: Array.from(s, (x, j) => (t95(n - 1) * Math.sqrt(Math.max(0, (s2[j] - (x * x) / n) / (n - 1)))) / Math.sqrt(n)),
  });
  const regret = blank(() => ({ mean: [] as number[], half: [] as number[] })), reward = blank(() => ({ mean: [] as number[], half: [] as number[] }));
  for (const al of algos) { regret[al] = curve(acc[al].g, acc[al].g2); reward[al] = curve(acc[al].r, acc[al].r2); }
  return { steps, seeds, algos: [...algos], regret, reward, final };
}

/** Mean of (a − b) over shared seeds, with a 95% interval. */
export const pairedDifference = (a: number[], b: number[]): Summary => summarize(a.map((x, i) => x - b[i]));

/**
 * Lai & Robbins (1985): in a steady Bernoulli world, any uniformly good strategy has regret growing
 * at least like C·ln T. This returns C. It is asymptotic: finite runs can sit below C·ln T.
 */
export function laiRobbins(means: number[]): number {
  const b = Math.max(...means);
  let C = 0;
  for (const m of means) if (m < b) {
    if (b === 1) continue; // KL is infinite
    const kl = (m > 0 ? m * Math.log(m / b) : 0) + (m < 1 ? (1 - m) * Math.log((1 - m) / (1 - b)) : 0);
    C += (b - m) / kl;
  }
  return C;
}

export interface SweepRow { epsilon: number; regret: Summary }
/** How much curiosity is right? Same seeds at every ε. */
export function* sweepJob(c: BanditConfig, eps: number[]): Job<SweepRow[]> {
  const rows: SweepRow[] = [];
  for (let i = 0; i < eps.length; i++) {
    const job = trialsJob({ ...c, epsilon: eps[i] }, ['egreedy']);
    let s = job.next();
    while (!s.done) { yield (i + s.value) / eps.length; s = job.next(); }
    rows.push({ epsilon: eps[i], regret: summarize(s.value.final.egreedy.regret) });
  }
  return rows;
}
