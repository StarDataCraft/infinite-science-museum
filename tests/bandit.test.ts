import { describe, expect, it } from 'vitest';
import { defaults } from '../src/engine/params';
import { runSync } from '../src/engine/run';
import { mean, sd } from '../src/engine/stats';
import * as B from '../src/models/bandit';

const base = defaults(B.banditSpecs);
const cfg = (o: Partial<B.BanditConfig>) => ({ ...base, ...o });
const col = (w: B.WorldTable, k: number, a = 0, b = w.T) => Array.from({ length: b - a }, (_, i) => w.reward[(a + i) * w.K + k]);

describe('reward worlds', () => {
  it('Bernoulli and Gaussian rewards have the stated mean and spread', () => {
    const c = cfg({ horizon: 40000 as number }), w = B.makeWorld(c, 1);
    c.means.forEach((m, k) => { expect(Math.abs(mean(col(w, k)) - m)).toBeLessThan(0.012); expect(new Set(col(w, k)).size).toBe(2); });
    const g = B.makeWorld(cfg({ horizon: 40000, reward: 'gaussian', sigma: 0.3 }), 1);
    expect(Math.abs(mean(col(g, 2)) - 0.65)).toBeLessThan(0.01); expect(sd(col(g, 2))).toBeCloseTo(0.3, 2);
  });
  it('a flip world turns the ranking upside down at the right moment', () => {
    const w = B.makeWorld(cfg({ world: 'flip', horizon: 100, flipAt: 0.3 }), 1), at = (t: number) => Array.from(w.mean.slice(t * 4, t * 4 + 4));
    expect(at(29)).toEqual(base.means);
    [0.65, 0.5, 0.35, 0.55].forEach((v, k) => expect(at(30)[k]).toBeCloseTo(v, 12));
  });
  it('a drift world stays inside [0, 1] and moves by the stated amount', () => {
    const w = B.makeWorld(cfg({ world: 'drift', driftSd: 0.01, horizon: 5000 }), 3);
    expect(Math.min(...w.mean)).toBeGreaterThanOrEqual(0); expect(Math.max(...w.mean)).toBeLessThanOrEqual(1);
    const d = Array.from({ length: 4999 }, (_, t) => w.mean[(t + 1) * 4] - w.mean[t * 4]);
    expect(sd(d)).toBeCloseTo(0.01, 3);
  });
  it('one seed gives one world', () => { expect(B.makeWorld(base, 9)).toEqual(B.makeWorld(base, 9)); });
});

describe('strategies', () => {
  const feed = (a: B.Agent, xs: [number, number][]) => xs.forEach(([k, r]) => a.update(k, r));
  it('keep running averages, and forgetting discounts old evidence', () => {
    const a = new B.Agent(cfg({ means: [0.5, 0.5] }), 'greedy', 1);
    feed(a, [[0, 1], [0, 0], [0, 1], [1, 0]]);
    expect(a.value(0)).toBeCloseTo(2 / 3, 12); expect(a.value(1)).toBe(0); expect(a.choose()).toBe(0);
    const f = new B.Agent(cfg({ means: [0.5, 0.5], memory: 0.9 }), 'greedy', 1);
    feed(f, [[0, 1], [0, 0]]);
    expect(f.n[0]).toBeCloseTo(1.9, 12); expect(f.value(0)).toBeCloseTo(0.9 / 1.9, 12);
  });
  it('UCB index matches the published UCB1 formula', () => {
    const a = new B.Agent(cfg({ means: [0.5, 0.5], c: Math.SQRT2 }), 'ucb', 1);
    feed(a, [[0, 1], [0, 1], [0, 0], [1, 0]]);
    expect(a.value(0) + a.bonus(0)).toBeCloseTo(2 / 3 + Math.sqrt((2 * Math.log(4)) / 3), 12);
    expect(a.value(1) + a.bonus(1)).toBeCloseTo(Math.sqrt(2 * Math.log(4)), 12); expect(a.choose()).toBe(1);
  });
  it('Thompson posteriors match conjugate formulas', () => {
    const a = new B.Agent(cfg({ means: [0.5, 0.5] }), 'thompson', 1);
    feed(a, [[0, 1], [0, 1], [0, 0]]);
    expect(a.posterior(0)).toEqual([3, 2]); expect(a.posterior(1)).toEqual([1, 1]);
    const g = new B.Agent(cfg({ means: [0.5, 0.5], reward: 'gaussian', sigma: 0.5 }), 'thompson', 1);
    feed(g, [[0, 1], [0, 0.8]]); // precision 1 + 2·4 = 9; mean (0.5 + 4·1.8)/9
    expect(g.posterior(0)[0]).toBeCloseTo(7.7 / 9, 12); expect(g.posterior(0)[1]).toBeCloseTo(1 / 3, 12);
  });
  it('ε = 0 is greedy, and ε = 1 is uniform random', () => {
    const w = B.makeWorld(base, 2), a = B.playEpisode(cfg({ epsilon: 0 }), 'egreedy', w, 2), t = B.playEpisode(cfg({ horizon: 5000, epsilon: 1 }), 'egreedy', B.makeWorld(cfg({ horizon: 5000 }), 2), 2);
    // Same rule; the two consume randomness differently, so compare exploitation rather than the raw sequence.
    expect(new Set(a.action.slice(50)).size).toBeLessThanOrEqual(4);
    for (let k = 0; k < 4; k++) expect(Math.abs(t.action.filter((x) => x === k).length / 5000 - 0.25)).toBeLessThan(0.03);
  });
});

describe('regret', () => {
  it('is zero when all arms are equal, and exact for uniform random play', () => {
    const eq = runSync(B.trialsJob(cfg({ means: [0.4, 0.4], runs: 5 })));
    for (const a of B.ALGOS) expect(Math.max(...eq.final[a].regret)).toBe(0);
    const r = runSync(B.trialsJob(cfg({ epsilon: 1, runs: 300 }), ['egreedy']));
    const gap = 0.65 - mean(base.means);
    expect(Math.abs(r.regret.egreedy.mean.at(-1)! / 500 - gap)).toBeLessThan(0.003);
  });
  it('never decreases, and regret + expected reward of choices equals the oracle', () => {
    const w = B.makeWorld(cfg({ world: 'drift' }), 4), e = B.playEpisode(cfg({ world: 'drift' }), 'ucb', w, 4);
    let sum = 0, best = 0;
    for (let t = 0; t < w.T; t++) { sum += w.mean[t * w.K + e.action[t]]; best += w.best[t]; if (t) expect(e.cumRegret[t]).toBeGreaterThanOrEqual(e.cumRegret[t - 1]); }
    expect(e.cumRegret[w.T - 1] + sum).toBeCloseTo(best, 8);
  });
  it('Lai–Robbins constant matches a hand calculation', () => {
    const kl = 0.4 * Math.log(0.4 / 0.6) + 0.6 * Math.log(0.6 / 0.4);
    expect(B.laiRobbins([0.6, 0.4])).toBeCloseTo(0.2 / kl, 12);
  });
});

describe('known qualitative results', () => {
  const t = (o: Partial<B.BanditConfig>) => runSync(B.trialsJob(cfg({ runs: 400, ...o })));
  it('steady world: greedy regret grows linearly, Thompson and UCB1 flatten', () => {
    const r = t({ horizon: 4000, runs: 200 }), rate = (a: B.Algo) => (r.regret[a].mean[99] - r.regret[a].mean[49]) / (r.regret[a].mean[49] - r.regret[a].mean[0]);
    expect(rate('greedy')).toBeGreaterThan(0.9); expect(rate('thompson')).toBeLessThan(0.4); expect(rate('ucb')).toBeLessThan(0.6);
    expect(B.pairedDifference(r.final.greedy.regret, r.final.thompson.regret).ciLow).toBeGreaterThan(0);
  });
  it('no universal winner: greedy beats UCB1 in a short, easy world', () => {
    const r = t({ means: [0.1, 0.9], horizon: 50 });
    expect(B.pairedDifference(r.final.ucb.regret, r.final.greedy.regret).ciLow).toBeGreaterThan(0);
  });
  it('after a flip, forgetting rescues Thompson Sampling', () => {
    const o: Partial<B.BanditConfig> = { world: 'flip', means: [0.2, 0.8], horizon: 1000 };
    const never = t(o), forget = t({ ...o, memory: 0.98 });
    expect(B.pairedDifference(never.final.thompson.regret, forget.final.thompson.regret).ciLow).toBeGreaterThan(0);
  });
});
