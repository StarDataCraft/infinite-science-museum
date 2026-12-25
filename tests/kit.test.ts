import { expect, it } from 'vitest';
import { Rng } from '../src/engine/rng';
import { defaults } from '../src/engine/params';
import * as P from '../src/models/pendulum';

/** Full turns of the lower arm for a 10 cm pendulum released by hand (±2° on each arm), with joint friction added. */
function turns(deg: number, lower: number, seed: number, rubbing: number) {
  const c = { ...defaults(P.pendulumSpecs), l1: 0.1, l2: 0.1 }, r = new Rng(seed), h = 0.0005;
  const y = P.initialState({ ...c, th1: deg + 4 * r.next() - 2, th2: lower + 4 * r.next() - 2 });
  let n = 0, last = Math.round(y[1] / (2 * Math.PI));
  for (let i = 0; i < 20 / h; i++) {
    P.rk4Step(c, y, h);
    // Joint friction slows each hinge, i.e. the upper arm and the angle between the arms.
    const w1 = y[2] * (1 - rubbing * h), rel = (y[3] - y[2]) * (1 - rubbing * h); y[2] = w1; y[3] = w1 + rel;
    const k = Math.round(y[1] / (2 * Math.PI)); if (k !== last) { n++; last = k; }
  }
  return n;
}
it.each([0.3, 0.6, 1.2, 2])('kit experiment 1: high releases disagree and low ones do not (friction %s per s)', (f) => {
  const high = Array.from({ length: 40 }, (_, i) => turns(150, 180, i, f)), low = Array.from({ length: 40 }, (_, i) => turns(10, 10, i, f));
  expect(low.every((x) => x === 0)).toBe(true);
  // Any ten throws should show several different counts.
  for (let i = 0; i < 40; i += 10) expect(new Set(high.slice(i, i + 10)).size).toBeGreaterThanOrEqual(2);
});
