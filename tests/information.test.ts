import { describe, expect, it } from 'vitest';
import { Rng } from '../src/engine/rng';
import { runSync } from '../src/engine/run';
import * as I from '../src/models/information';

const randomP = (r: Rng, n: number) => I.normalize(Array.from({ length: n }, () => r.gamma(0.7)));

describe('entropy', () => {
  it('is 0 for a certain source and log2 n for a uniform one', () => {
    expect(I.entropy([1, 0, 0])).toBe(0);
    for (const n of [2, 3, 8]) expect(I.entropy(Array(n).fill(1 / n))).toBeCloseTo(Math.log2(n), 12);
    expect(I.entropy([0.5, 0.25, 0.25])).toBe(1.5);
    expect(I.h2(0.11)).toBeCloseTo(0.4999, 3); // textbook value: h(0.11) ≈ ½
  });
  it('equals the average surprisal', () => {
    const p = [0.1, 0.2, 0.7];
    expect(I.entropy(p)).toBeCloseTo(p.reduce((s, x) => s + x * I.surprisal(x), 0), 12);
    expect(I.surprisal(1 / 8)).toBe(3); expect(I.surprisal(0)).toBe(Infinity);
  });
  it('obeys the identities for 200 random joint distributions', () => {
    const r = new Rng(1);
    for (let i = 0; i < 200; i++) {
      const p = randomP(r, 20), s = I.jointStats(p, 4, 5);
      // Independent route: I = Σ p log p/(px py), H(Y|X) = Σ px H(Y|X=x).
      let mi = 0, hyx = 0;
      for (let x = 0; x < 4; x++) {
        const row = p.slice(x * 5, x * 5 + 5);
        hyx += s.px[x] * I.entropy(row.map((v) => v / s.px[x]));
        row.forEach((v, y) => { if (v > 0) mi += v * Math.log2(v / (s.px[x] * s.py[y])); });
      }
      expect(s.mi).toBeCloseTo(mi, 10); expect(s.hyGivenX).toBeCloseTo(hyx, 10);
      expect(s.hxy).toBeCloseTo(s.hx + s.hyGivenX, 10); expect(s.mi).toBeLessThanOrEqual(Math.min(s.hx, s.hy) + 1e-12);
      expect(s.hxGivenY).toBeLessThanOrEqual(s.hx + 1e-12); expect(s.hx).toBeLessThanOrEqual(2 + 1e-12);
    }
  });
  it('mutual information: 0 when independent, H(X) when copied', () => {
    expect(I.jointStats(I.JOINT_PRESETS.independent, 5, 5).mi).toBeCloseTo(0, 12);
    const c = I.jointStats(I.JOINT_PRESETS.copy, 5, 5);
    expect(c.mi).toBeCloseTo(Math.log2(5), 12); expect(c.hxGivenY).toBeCloseTo(0, 12); expect(c.corr).toBeCloseTo(1, 12);
  });
});

describe('noisy channel', () => {
  it('capacity: 1 bit with no noise, 0 at a coin flip, 1 again when always wrong', () => {
    expect([I.bscCapacity(0), I.bscCapacity(0.5), I.bscCapacity(1)]).toEqual([1, 0, 1]);
    expect(I.bscInfo(0.5, 0.2)).toBeCloseTo(I.bscCapacity(0.2), 12);
    expect(I.bscInfo(0.2, 0.1)).toBeLessThan(I.bscCapacity(0.1));
  });
  it('formula agrees with the joint distribution', () => {
    const q = 0.3, f = 0.15;
    expect(I.bscInfo(q, f)).toBeCloseTo(I.jointStats([(1 - q) * (1 - f), (1 - q) * f, q * f, q * (1 - f)], 2, 2).mi, 12);
  });
  it('majority error: closed form for n = 3 and agreement with simulation', () => {
    const f = 0.2;
    expect(I.majorityError(f, 1)).toBeCloseTo(f, 12);
    expect(I.majorityError(f, 3)).toBeCloseTo(3 * f * f - 2 * f ** 3, 12);
    const bits = Array.from({ length: 100000 }, (_, i) => i % 2), out = I.transmit(bits, f, 5, new Rng(2));
    const rate = (y: Uint8Array) => bits.reduce((s, b, i) => s + (b ^ y[i]), 0) / bits.length;
    expect(Math.abs(rate(out.raw) - f)).toBeLessThan(0.006);
    expect(Math.abs(rate(out.decoded) - I.majorityError(f, 5))).toBeLessThan(0.005);
    expect(Math.abs(I.pairedInfo(bits, out.raw).mi - I.bscCapacity(f))).toBeLessThan(0.01);
  });
  it('full noise inverts every bit and loses nothing', () => {
    const b = [0, 1, 1, 0], o = I.transmit(b, 1, 1, new Rng(1));
    expect(Array.from(o.raw)).toEqual([1, 0, 0, 1]); expect(I.pairedInfo(b, o.raw).mi).toBe(1);
  });
});

describe('estimating from samples', () => {
  it('plug-in entropy is too low by about (K−1)/2N; the corrections remove most of it', () => {
    const { truth, rows } = runSync(I.samplingJob(I.normalize([1, 1, 1, 1, 1, 1]), [50], 4000, 1)), r = rows[0];
    expect(r.plugin).toBeLessThan(truth);
    expect(Math.abs(r.plugin - r.predicted)).toBeLessThan(0.006);
    expect(Math.abs(r.millerMadow - truth)).toBeLessThan(0.2 * Math.abs(r.plugin - truth));
    expect(Math.abs(r.jackknife - truth)).toBeLessThan(0.2 * Math.abs(r.plugin - truth));
  });
  it('jackknife matches a literal leave-one-out loop', () => {
    const c = [3, 1, 5], xs = c.flatMap((n, i) => Array(n).fill(i)), n = xs.length;
    const loo = xs.map((_, i) => I.plugin(I.countSymbols(xs.filter((__, j) => j !== i), 3)));
    expect(I.jackknife(c)).toBeCloseTo(n * I.plugin(c) - ((n - 1) / n) * loo.reduce((a, b) => a + b, 0), 10);
  });
  it('independent variables show false mutual information that shrinks like 1/N', () => {
    const { truth, rows } = runSync(I.miSamplingJob(I.JOINT_PRESETS.independent, 5, 5, [100, 1000], 1500, 1));
    expect(truth).toBeCloseTo(0, 12);
    expect(rows[1].estimate).toBeCloseTo(rows[1].predicted, 3);
    expect(rows[0].estimate / rows[1].estimate).toBeGreaterThan(8);
  });
});

describe('entropy is not usefulness', () => {
  it('junk bits raise H(X) but not I(X;T)', () => {
    const junk = 3, q = 0.8, w: number[] = [];
    for (let x = 0; x < 2 ** (junk + 1); x++) for (let t = 0; t < 2; t++) w.push((x >> junk) === t ? q : 1 - q);
    const s = I.jointStats(w, 2 ** (junk + 1), 2);
    expect(s.hx).toBeCloseTo(I.reportEntropy(junk), 12); expect(s.mi).toBeCloseTo(I.reportUseful(q), 12);
  });
  it('a memorising learner approaches the best score with data, and junk slows it down', () => {
    const acc = (j: number, n: number) => runSync(I.junkJob(0.9, n, 60, 1, j)).at(-1)!.learner;
    expect(acc(0, 200)).toBeCloseTo(0.9, 1); expect(acc(0, 200)).toBeGreaterThan(acc(8, 200) + 0.1);
    expect(acc(4, 5000)).toBeGreaterThan(0.88);
  });
  it('shuffling a sentence leaves its letter entropy exactly unchanged', () => {
    const s = 'the moon pulls the sea', r = new Rng(4);
    expect(I.letterEntropy(I.shuffleText(s, r))).toBeCloseTo(I.letterEntropy(s), 12);
    expect([...I.shuffleText('月は海を引く', r)].sort()).toEqual([...'月は海を引く'].sort());
  });
});
