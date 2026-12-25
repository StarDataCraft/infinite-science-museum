import { describe, expect, it } from 'vitest';
import { defaults, sanitize } from '../src/engine/params';
import { makeRecord, toCSV, toJSON } from '../src/engine/record';
import { Rng } from '../src/engine/rng';
import { Cancelled, runChunked, runSync, type Job } from '../src/engine/run';
import { betaPdf } from '../src/engine/special';
import { cos, sin } from '../src/engine/trig';
import { linearFit, mean, sd, summarize, t95 } from '../src/engine/stats';
import { banditSpecs } from '../src/models/bandit';

describe('random numbers', () => {
  it('repeat exactly for one seed and differ across seeds and streams', () => {
    const f = (s: number, k = 0) => { const r = new Rng(s, k); return Array.from({ length: 5 }, () => r.next()); };
    expect(f(7)).toEqual(f(7));
    expect(f(7)).not.toEqual(f(8));
    expect(f(7)).not.toEqual(f(7, 1));
  });
  it('have the right moments (uniform, normal, gamma, beta)', () => {
    const r = new Rng(3), n = 200000, take = (g: () => number) => Array.from({ length: n }, g);
    const u = take(() => r.next()), z = take(() => r.normal()), g = take(() => r.gamma(2.5)), g2 = take(() => r.gamma(0.4)), b = take(() => r.beta(3, 7));
    expect(mean(u)).toBeCloseTo(0.5, 2); expect(sd(u) ** 2).toBeCloseTo(1 / 12, 3);
    expect(Math.abs(mean(z))).toBeLessThan(0.01); expect(sd(z)).toBeCloseTo(1, 2);
    expect(Math.abs(mean(g) - 2.5)).toBeLessThan(0.02); expect(Math.abs(sd(g) ** 2 - 2.5)).toBeLessThan(0.06);
    expect(Math.abs(mean(g2) - 0.4)).toBeLessThan(0.01);
    expect(mean(b)).toBeCloseTo(0.3, 2); expect(sd(b) ** 2).toBeCloseTo(0.21 / 11, 3);
  });
  it('are not serially correlated and fill 16 bins evenly (χ² test)', () => {
    const r = new Rng(11), n = 160000, x = Array.from({ length: n }, () => r.next()), c = new Array(16).fill(0);
    x.forEach((v) => c[Math.floor(v * 16)]++);
    expect(c.reduce((s, o) => s + (o - n / 16) ** 2 / (n / 16), 0)).toBeLessThan(37.7); // p = 0.001, 15 df
    let s = 0;
    for (let i = 1; i < n; i++) s += (x[i] - 0.5) * (x[i - 1] - 0.5);
    expect(Math.abs((s / n) * 12)).toBeLessThan(0.01);
  });
});

describe('portable sine and cosine', () => {
  it('stay within 2 units in the last place of the built-in versions', () => {
    const r = new Rng(8);
    for (let i = 0; i < 50000; i++) {
      const x = (r.next() - 0.5) * (i % 2 ? 20 : 4000);
      expect(Math.abs(sin(x) - Math.sin(x))).toBeLessThan(2.3e-16); expect(Math.abs(cos(x) - Math.cos(x))).toBeLessThan(2.3e-16);
    }
    expect([sin(0), cos(0), sin(NaN)]).toEqual([0, 1, NaN]);
  });
});

describe('statistics', () => {
  it('match hand-computed values', () => {
    expect(sd([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.13809, 5);
    expect(t95(10)).toBeCloseTo(2.228, 2); expect(t95(30)).toBeCloseTo(2.042, 2); expect(t95(1000)).toBeCloseTo(1.962, 3);
    const f = linearFit([0, 1, 2], [1, 3, 5]); expect([f.slope, f.intercept, f.r2]).toEqual([2, 1, 1]);
  });
  it('95% intervals cover the truth about 95% of the time', () => {
    const r = new Rng(5); let hit = 0;
    for (let i = 0; i < 4000; i++) { const s = summarize(Array.from({ length: 12 }, () => r.normal())); if (s.ciLow < 0 && s.ciHigh > 0) hit++; }
    expect(hit / 4000).toBeGreaterThan(0.935); expect(hit / 4000).toBeLessThan(0.965);
  });
  it('the Beta density integrates to one', () => {
    let s = 0; for (let i = 0; i < 2000; i++) s += betaPdf((i + 0.5) / 2000, 3.5, 12) / 2000;
    expect(s).toBeCloseTo(1, 6);
  });
});

describe('configurations', () => {
  it('survive garbage, clamp ranges and reject wrong types', () => {
    const d = defaults(banditSpecs);
    for (const bad of [null, 5, 'x', [], { means: [NaN], horizon: 'many', algo: 'cheat', epsilon: Infinity }]) expect(sanitize(banditSpecs, bad)).toEqual(d);
    expect(sanitize(banditSpecs, { epsilon: 9, horizon: 1e9, means: [-1, 2], runs: 3.6 })).toMatchObject({ epsilon: 1, horizon: 5000, means: [0, 1], runs: 4 });
  });
});

describe('records', () => {
  const rec = makeRecord({ exhibit: 'exploration', experiment: 'demo', kind: 'stochastic', method: 'm', seeds: [1, 2], config: { a: 1 }, settings: {}, summary: { x: 1.5 }, columns: ['a', 'note'], rows: [[1, 'say "hi", you'], [0.1 + 0.2, '=SUM(A1)'], [-3, null]] });
  it('CSV keeps full precision, escapes text and carries what is needed to re-run', () => {
    const lines = toCSV(rec).trimEnd().split('\n'), data = lines.filter((l) => !l.startsWith('#'));
    expect(data).toEqual(['a,note', '1,"say ""hi"", you"', "0.30000000000000004,'=SUM(A1)", '-3,']);
    expect(lines.find((l) => l.startsWith('# config'))).toBe('# config: {"a":1}');
    expect(lines.find((l) => l.startsWith('# seeds'))).toBe('# seeds: [1,2]');
    expect(lines.find((l) => l.startsWith('# rng'))).toContain('xoshiro');
  });
  it('JSON round-trips', () => { expect(JSON.parse(toJSON(rec))).toEqual(rec); });
});

describe('jobs', () => {
  function* job(): Job<number> { for (let i = 0; i < 1000; i++) yield i / 1000; return 42; }
  it('give the same answer chunked and unchunked, and can be cancelled', async () => {
    expect(runSync(job())).toBe(42);
    expect(await runChunked(job(), undefined, undefined, 0.01)).toBe(42);
    const ac = new AbortController(); ac.abort();
    await expect(runChunked(job(), undefined, ac.signal, 0)).rejects.toBeInstanceOf(Cancelled);
  });
});
