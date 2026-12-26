import { describe, expect, it } from 'vitest';
import { EXHIBITS } from '../src/content';
import { STORIES } from '../src/content/story';
import { outcome, type Bi, type Challenge, type Inquiry, type Outcome } from '../src/content/types';
import { plainText, reading } from '../src/content/ruby';
import { defaults } from '../src/engine/params';
import { runSync } from '../src/engine/run';
import { banditSpecs } from '../src/models/bandit';
import { infoSpecs } from '../src/models/information';
import { pendulumSpecs } from '../src/models/pendulum';

const { chaos, information, exploration } = EXHIBITS;

describe('each printed explanation matches what the engine actually finds', () => {
  const expected: Record<string, Outcome> = {
    'chaos-eps': 'increase', 'chaos-mass': 'same', 'chaos-moon': 'increase', 'chaos-gentle': 'decrease',
    'info-noise': 'increase', 'info-coin': 'decrease', 'info-shuffle': 'same', 'info-junk': 'same',
    'explore-eps': 'decrease', 'explore-too-much': 'increase', 'explore-optimism': 'decrease', 'explore-forget': 'increase',
  };
  const all = [...chaos.inquiries, ...information.inquiries, ...exploration.inquiries] as Inquiry<never>[];
  it('covers every inquiry', () => expect(all.map((q) => q.id).sort()).toEqual(Object.keys(expected).sort()));
  it.each(all.map((q) => [q.id, q] as const))('%s', (id, q) => {
    const r = runSync(q.run(q.before, q.after));
    expect(outcome(r, q.tolerance)).toBe(expected[id]);
    if (id === 'chaos-eps') expect(r.after / r.before).toBeLessThan(2);
    if (id === 'chaos-moon') expect(r.after / r.before).toBeCloseTo(Math.sqrt(9.81 / 1.62), 1);
    if (id === 'info-coin') expect(r.after).toBeCloseTo(0.469, 3);
  });
});

describe('every challenge fails at the default settings and has at least one solution', () => {
  const pd = defaults(pendulumSpecs), nd = defaults(infoSpecs), bd = defaults(banditSpecs);
  const ring = Array.from({ length: 25 }, (_, i) => (Math.abs(Math.floor(i / 5) - 2) * 2 === i % 5 ? 20 : 0));
  const sol: Record<string, unknown> = {
    'long-companions': { ...pd, th1: 110, th2: 90 },
    'low-chaos': { ...pd, th1: -75, th2: 75 },
    'energy-lies': { ...pd, th1: -130, th2: 150 },
    'one-and-a-half': { ...nd, weights: [50, 25, 25, 0] },
    'loud-and-useless': { ...nd, junk: 6, reliability: 0.55 },
    'hidden-bond': { ...nd, joint: ring },
    'faithful-liar': { ...nd, flip: 0.98 },
    'greedy-trap': { ...bd, means: [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.2] },
    'greedy-wins': { ...bd, means: [0.1, 0.9], horizon: 50 },
    'thompson-fooled': { ...bd, means: [0.1, 0.9], world: 'flip', horizon: 1000, memory: 0.98 },
  };
  const rows: [string, Challenge<never>, unknown][] = [
    ...chaos.challenges.map((c) => [c.id, c, pd] as [string, Challenge<never>, unknown]),
    ...information.challenges.map((c) => [c.id, c, nd] as [string, Challenge<never>, unknown]),
    ...exploration.challenges.map((c) => [c.id, c, bd] as [string, Challenge<never>, unknown]),
  ];
  it.each(rows)('%s', (id, c, def) => {
    const run = (x: unknown) => runSync(c.check(x as never));
    expect(run(def).every((m) => m.ok), 'default must not already solve it').toBe(false);
    const got = run(sol[id]);
    expect(got.every((m) => m.ok), JSON.stringify(got.map((m) => [m.value, m.ok]))).toBe(true);
  });
  it('gives each exhibit at least three', () => { for (const e of [chaos, information, exploration]) expect(e.challenges.length).toBeGreaterThanOrEqual(3); });
});

describe('Japanese text', () => {
  const isBi = (v: unknown): v is Bi => !!v && typeof v === 'object' && 'en' in v && 'ja' in v;
  const walk = (v: unknown, f: (b: Bi, path: string) => void, path = '') => {
    if (isBi(v)) return f(v, path);
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!['before', 'after'].includes(k)) walk(x, f, `${path}/${k}`);
  };
  it('exists for every piece of text', () => { walk(EXHIBITS, (b, p) => { expect(b.en.trim(), p).not.toBe(''); expect(b.ja.trim(), p).not.toBe(''); }); });
  it('and Chinese exists everywhere, with no kana or furigana markup left in it', () => { walk({ EXHIBITS, STORIES }, (b, p) => { expect(b.zh.trim(), p).not.toBe(''); expect(b.zh, p).not.toMatch(/[\u3040-\u30ff{}|]/); }); });
  it('Chinese and English quote the same numbers', () => {
    // Numbers written with digits must agree, so that a translation cannot change a claim.
    const nums = (s: string) => (plainText(s).match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n, i, a) => (n > 12 || !Number.isInteger(n)) && a.indexOf(n) === i).sort((a, b) => a - b);
    const bad: string[] = [];
    walk({ EXHIBITS, STORIES }, (b, p) => { if (String(nums(b.en)) !== String(nums(b.zh))) bad.push(`${p}: ${nums(b.en)} / ${nums(b.zh)}`); });
    expect(bad).toEqual([]);
  });
  it('gives a reading for every kanji a child will meet', () => {
    const missing: string[] = [];
    for (const e of Object.values(EXHIBITS)) walk({ name: e.name, q: e.question, t: e.teaser, guide: e.guide, inq: e.inquiries, ideas: e.ideas, ch: e.challenges }, (b, p) => {
      if (/\p{Script=Han}/u.test(reading(b.ja))) missing.push(`${p}: ${reading(b.ja)}`);
    });
    walk(STORIES, (b, p) => { if (/\p{Script=Han}/u.test(reading(b.ja))) missing.push(`${p}: ${reading(b.ja)}`); });
    expect(missing).toEqual([]);
  });
  it('markup is well formed', () => { walk({ EXHIBITS, STORIES }, (b, p) => expect(plainText(b.ja), p).not.toMatch(/[{}|]/)); });
});
