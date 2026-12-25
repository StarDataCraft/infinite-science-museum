/** Shannon information measures, noisy channels and entropy estimation. All entropies in bits. */
import { choice, int, list, num, text, type ConfigOf } from '../engine/params';
import { Rng } from '../engine/rng';
import type { Job } from '../engine/run';
import { summarize } from '../engine/stats';

export const JOINT_N = 5;
export const PICTURE_N = 16;
const pic = (rows: string[]) => rows.join('').replace(/#/g, '1').replace(/\./g, '0');
export const ROCKET = pic([
  '.......##.......', '......####......', '.....######.....', '.....##..##.....', '....##....##....', '....##....##....', '....###..###....', '....########....',
  '....########....', '...##########...', '..############..', '.####.####.####.', '.###..####..###.', '.......##.......', '......#..#......', '.....#.##.#.....',
]);
export const CAT = pic([
  '................', '..#..........#..', '..##........##..', '..###......###..', '..############..', '..############..', '..##..####..##..', '..##..####..##..',
  '..############..', '..#####..#####..', '..####.##.####..', '..############..', '...##########...', '....########....', '................', '................',
]);
/** Any text becomes a valid picture: missing or strange characters count as white. */
export const pictureBits = (s: string) => Uint8Array.from({ length: PICTURE_N ** 2 }, (_, i) => (s[i] === '1' ? 1 : 0));
export const infoSpecs = {
  bench: choice(['source', 'channel', 'pair', 'meaning'] as const, 'channel'),
  /** Unnormalised weights of the source's symbols. */
  weights: list(0, 100, 2, 8, [40, 30, 20, 10]),
  /** Probability that a sent bit is flipped. */
  flip: num(0, 1, 0.01, 0.1),
  /** Repetition code: each bit is sent this many times and the majority wins. */
  repeat: choice(['1', '3', '5', '7'] as const, '1'),
  /** 16 × 16 black-and-white picture, row by row, as a string of 0 and 1. */
  picture: text(256, ROCKET),
  /** Row-major weights over (x, y), 5 × 5. */
  joint: list(0, 100, JOINT_N * JOINT_N, JOINT_N * JOINT_N, Array.from({ length: 25 }, () => 4)),
  /** Meaning bench: junk bits and how reliable the one relevant bit is. */
  junk: int(0, 10, 3),
  reliability: num(0.5, 1, 0.01, 0.9),
  phrase: text(400, 'the moon pulls the sea and the sea remembers'),
  seed: int(0, 999999, 1),
} as const;
export type InfoConfig = ConfigOf<typeof infoSpecs>;

const log2 = Math.log2;
const plogp = (p: number) => (p > 0 ? -p * log2(p) : 0);

export function normalize(w: ArrayLike<number>): number[] {
  let s = 0;
  for (let i = 0; i < w.length; i++) s += w[i];
  return Array.from(w, (x) => (s > 0 ? x / s : 1 / w.length));
}
/** Information content (surprisal) of an outcome with probability p. */
export const surprisal = (p: number) => (p > 0 ? -log2(p) : Infinity);
export const entropy = (p: ArrayLike<number>) => { let h = 0; for (let i = 0; i < p.length; i++) h += plogp(p[i]); return h; };
export const h2 = (p: number) => plogp(p) + plogp(1 - p);

export function countSymbols(xs: ArrayLike<number>, k: number): number[] {
  const c = new Array<number>(k).fill(0);
  for (let i = 0; i < xs.length; i++) c[xs[i]]++;
  return c;
}

/* ---------- Entropy estimators, from counts ---------- */
export const plugin = (c: number[]) => entropy(normalize(c));
/** Miller–Madow (1955): adds (observed symbols − 1) / 2N, converted to bits. */
export function millerMadow(c: number[]) {
  const n = c.reduce((a, b) => a + b, 0);
  return plugin(c) + (c.filter((x) => x > 0).length - 1) / (2 * n * Math.LN2);
}
/** Leave-one-out jackknife. */
export function jackknife(c: number[]) {
  const n = c.reduce((a, b) => a + b, 0);
  if (n < 2) return plugin(c);
  let s = 0;
  for (let i = 0; i < c.length; i++) if (c[i] > 0) { const d = c.slice(); d[i]--; s += c[i] * plugin(d); }
  return n * plugin(c) - ((n - 1) / n) * s;
}

/* ---------- Two variables ---------- */
export interface JointStats { px: number[]; py: number[]; hx: number; hy: number; hxy: number; hxGivenY: number; hyGivenX: number; mi: number; corr: number }

/** `w[x * ny + y]`; numerical values of X and Y are 0..n−1 for the correlation coefficient. */
export function jointStats(w: ArrayLike<number>, nx: number, ny: number): JointStats {
  const p = normalize(w), px = new Array<number>(nx).fill(0), py = new Array<number>(ny).fill(0);
  let ex = 0, ey = 0, exx = 0, eyy = 0, exy = 0;
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) {
    const q = p[x * ny + y];
    px[x] += q; py[y] += q; ex += q * x; ey += q * y; exx += q * x * x; eyy += q * y * y; exy += q * x * y;
  }
  const hx = entropy(px), hy = entropy(py), hxy = entropy(p);
  const v = (exx - ex * ex) * (eyy - ey * ey);
  return { px, py, hx, hy, hxy, hxGivenY: hxy - hy, hyGivenX: hxy - hx, mi: Math.max(0, hx + hy - hxy), corr: v > 1e-15 ? (exy - ex * ey) / Math.sqrt(v) : 0 };
}

export const JOINT_PRESETS: Record<string, number[]> = (() => {
  const f = (g: (x: number, y: number) => number) => Array.from({ length: 25 }, (_, i) => g(Math.floor(i / 5), i % 5));
  return {
    independent: f(() => 4),
    copy: f((x, y) => (x === y ? 20 : 0)),
    noisyCopy: f((x, y) => (x === y ? 12 : Math.abs(x - y) === 1 ? 4 : 0)),
  };
})();

/* ---------- Binary symmetric channel ---------- */
export const bscCapacity = (f: number) => 1 - h2(f);
/** I(X;Y) per use when the input is 1 with probability q. */
export const bscInfo = (q: number, f: number) => Math.max(0, h2(q * (1 - f) + (1 - q) * f) - h2(f));
/** Chance that a majority vote over n (odd) copies is wrong. */
export function majorityError(f: number, n: number) {
  let s = 0, c = 1;
  for (let k = 0; k <= n; k++) {
    if (k > n / 2) s += c * f ** k * (1 - f) ** (n - k);
    c = (c * (n - k)) / (k + 1);
  }
  return s;
}
/** Sends bits `repeat` times each and decodes by majority. `raw` is the first received copy. */
export function transmit(bits: ArrayLike<number>, f: number, repeat: number, rng: Rng) {
  const raw = new Uint8Array(bits.length), decoded = new Uint8Array(bits.length);
  let flips = 0;
  for (let i = 0; i < bits.length; i++) {
    let ones = 0;
    for (let r = 0; r < repeat; r++) {
      const e = rng.next() < f ? 1 : 0, y = bits[i] ^ e;
      flips += e; ones += y;
      if (r === 0) raw[i] = y;
    }
    decoded[i] = ones > repeat / 2 ? 1 : 0;
  }
  return { raw, decoded, flips };
}
export function pairedInfo(x: ArrayLike<number>, y: ArrayLike<number>) {
  const c = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i++) c[x[i] * 2 + y[i]]++;
  return jointStats(c, 2, 2);
}

/* ---------- Sampling studies ---------- */
export interface SamplingRow { n: number; plugin: number; pluginSd: number; millerMadow: number; mmSd: number; jackknife: number; jackSd: number; predicted: number }

/** Repeats the same estimate on `reps` fresh samples at each sample size. */
export function* samplingJob(p: number[], sizes: number[], reps: number, seed: number): Job<{ truth: number; rows: SamplingRow[] }> {
  const truth = entropy(p), k = p.filter((x) => x > 0).length, rows: SamplingRow[] = [];
  let done = 0;
  for (let si = 0; si < sizes.length; si++) {
    const n = sizes[si], a: number[] = [], b: number[] = [], c: number[] = [];
    for (let r = 0; r < reps; r++) {
      const rng = new Rng(seed + r, si + 1), counts = new Array<number>(p.length).fill(0);
      for (let i = 0; i < n; i++) counts[rng.categorical(p)]++;
      a.push(plugin(counts)); b.push(millerMadow(counts)); c.push(jackknife(counts));
      if (r % 10 === 9) yield (done + (r + 1) / reps) / sizes.length;
    }
    done++;
    const [A, B, C] = [summarize(a), summarize(b), summarize(c)];
    rows.push({ n, plugin: A.mean, pluginSd: A.sd, millerMadow: B.mean, mmSd: B.sd, jackknife: C.mean, jackSd: C.sd, predicted: truth - (k - 1) / (2 * n * Math.LN2) });
  }
  return { truth, rows };
}

export interface MiRow { n: number; estimate: number; sd: number; predicted: number }
/** Plug-in mutual information from finite samples. It is biased upwards, even for independent variables. */
export function* miSamplingJob(w: number[], nx: number, ny: number, sizes: number[], reps: number, seed: number): Job<{ truth: number; rows: MiRow[] }> {
  const p = normalize(w), s = jointStats(w, nx, ny), rows: MiRow[] = [];
  const pos = (a: number[]) => a.filter((x) => x > 0).length;
  const bias = pos(p) - pos(s.px) - pos(s.py) + 1;
  for (let si = 0; si < sizes.length; si++) {
    const n = sizes[si], e: number[] = [];
    for (let r = 0; r < reps; r++) {
      const rng = new Rng(seed + r, 100 + si), c = new Array<number>(p.length).fill(0);
      for (let i = 0; i < n; i++) c[rng.categorical(p)]++;
      e.push(jointStats(c, nx, ny).mi);
      if (r % 10 === 9) yield (si + (r + 1) / reps) / sizes.length;
    }
    const S = summarize(e);
    // The signs of the entropy corrections combine to −(Kxy − Kx − Ky + 1) on H, so + on I.
    rows.push({ n, estimate: S.mean, sd: S.sd, predicted: s.mi + bias / (2 * n * Math.LN2) });
  }
  return { truth: s.mi, rows };
}

/* ---------- Entropy versus usefulness ---------- */
/**
 * A report X = (one relevant bit, `junk` coin flips) about a fair yes/no target T.
 * The relevant bit equals T with probability q. The junk is independent of T.
 */
export const reportEntropy = (junk: number) => 1 + junk;
export const reportUseful = (q: number) => 1 - h2(q);

/** A learner that only memorises: it looks up each full report among its training examples. */
export function lookupAccuracy(junk: number, q: number, train: number, test: number, rng: Rng) {
  const size = 2 ** (junk + 1), votes = new Int32Array(size);
  const draw = () => {
    const t = rng.int(2), sig = rng.next() < q ? t : 1 - t;
    return { t, x: sig * 2 ** junk + rng.int(2 ** junk) };
  };
  for (let i = 0; i < train; i++) { const { t, x } = draw(); votes[x] += t ? 1 : -1; }
  let ok = 0;
  for (let i = 0; i < test; i++) {
    const { t, x } = draw(), v = votes[x];
    ok += (v === 0 ? rng.int(2) : v > 0 ? 1 : 0) === t ? 1 : 0;
  }
  return ok / test;
}

export interface JunkRow { junk: number; entropy: number; useful: number; best: number; learner: number; learnerSd: number }
export function* junkJob(q: number, train: number, reps: number, seed: number, maxJunk = 10): Job<JunkRow[]> {
  const rows: JunkRow[] = [];
  for (let j = 0; j <= maxJunk; j++) {
    const a: number[] = [];
    for (let r = 0; r < reps; r++) { a.push(lookupAccuracy(j, q, train, 500, new Rng(seed + r, 200 + j))); if (r % 5 === 4) yield (j + r / reps) / (maxJunk + 1); }
    const S = summarize(a);
    rows.push({ junk: j, entropy: reportEntropy(j), useful: reportUseful(q), best: q, learner: S.mean, learnerSd: S.sd });
  }
  return rows;
}

/* ---------- Text ---------- */
export function letterEntropy(s: string) {
  const m = new Map<string, number>();
  let n = 0;
  for (const ch of s) { m.set(ch, (m.get(ch) ?? 0) + 1); n++; }
  return n ? plugin([...m.values()]) : 0;
}
export const shuffleText = (s: string, rng: Rng) => rng.shuffle([...s]).join('');
/** Same length; letters drawn uniformly from the set of characters in `s`. */
export function randomText(s: string, rng: Rng) {
  const cs = [...s], set = [...new Set(cs)];
  return cs.map(() => set[rng.int(set.length)]).join('');
}
