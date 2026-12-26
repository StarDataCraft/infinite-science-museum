import { describe, expect, it } from 'vitest';
import { EXHIBITS } from '../src/content';
import * as D from '../src/content/storyData';
import { defaults } from '../src/engine/params';
import { runSync } from '../src/engine/run';
import * as B from '../src/models/bandit';

describe('every number told in the step-by-step explanations', () => {
  it('paper: 10 folds are about 10 cm, 20 folds are taller than 30 storeys of 3.3 m', () => {
    expect(D.foldedMetres(10)).toBeCloseTo(0.1, 2); expect(D.foldedMetres(20)).toBeGreaterThan(30 * 3.3);
  });
  it('pendulum: every tenfold growth of the gap takes at most a few seconds', () => {
    const t = D.tenfoldTimes().map((x) => x.t);
    expect(t).toHaveLength(4);
    t.forEach((x, i) => expect(x - (t[i - 1] ?? 0)).toBeLessThan(4));
  });
  it('pendulum: 1000 times closer means 12.7 s instead of 9.0 s', () => {
    const q = EXHIBITS.chaos.inquiries[0], r = runSync(q.run(q.before, q.after));
    expect([r.before.toFixed(1), r.after.toFixed(1)]).toEqual(['9.0', '12.7']);
  });
  it('boxes: questions 1, 2, 3, 3 average 1.75, and a real questioning order achieves it', () => {
    expect(D.boxQuestions).toEqual([1, 2, 3, 3]); expect(D.boxAverage).toBe(1.75);
    expect(D.LIARS.map((x) => x.bits)).toEqual([1, 0, 1]);
  });
  it('restaurants: 15 of 100 are stuck for good, checked by playing it out', () => {
    expect(D.firstVisits().stuck).toBe(15);
    expect(D.mealsMissed().stuck).toBeCloseTo(20, 9); expect(D.mealsMissed().curious).toBeCloseTo(1, 9);
    const c = { ...defaults(B.banditSpecs), means: [0.7, 0.5], horizon: 300 }, n = 4000;
    let stuck = 0;
    for (let s = 1; s <= n; s++) {
      const w = B.makeWorld(c, s), e = B.playEpisode(c, 'greedy', w, s), first = [e.action.indexOf(0), e.action.indexOf(1)];
      if (e.reward[first[0]] === 0 && e.reward[first[1]] === 1) { stuck++; expect(e.action.slice(2).every((a) => a === 1)).toBe(true); }
    }
    expect(Math.abs(stuck / n - 0.15)).toBeLessThan(0.02);
  });
});
