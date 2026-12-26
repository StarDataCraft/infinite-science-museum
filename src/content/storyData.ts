/** The numbers behind the step-by-step figures, computed from the museum's models. */
import { defaults } from '../engine/params';
import { entropy, surprisal, bscCapacity } from '../models/information';
import * as P from '../models/pendulum';

export const PAPER_MM = 0.1;
export const foldedMetres = (folds: number) => (PAPER_MM * 2 ** folds) / 1000;

/** First time the twins' gap reaches each tenfold multiple of its starting size, in seconds. */
export function tenfoldTimes(): { gap: number; t: number }[] {
  const c = defaults(P.pendulumSpecs), a = P.initialState(c), b = P.initialState(c, P.epsDeg(c)), out: { gap: number; t: number }[] = [];
  let k = 1;
  for (let i = 1; k <= 4 && i * c.dt < 60; i++) {
    P.rk4Step(c, a, c.dt); P.rk4Step(c, b, c.dt);
    const target = P.epsDeg(c) * 10 ** k;
    if ((P.poseDistance(a, b) * 180) / Math.PI >= target) { out.push({ gap: target, t: i * c.dt }); k++; }
  }
  return out;
}

export const BOXES = [1 / 2, 1 / 4, 1 / 8, 1 / 8];
export const boxQuestions = BOXES.map(surprisal);
export const boxAverage = entropy(BOXES);
export const LIARS = [0, 0.5, 1].map((lie) => ({ lie, bits: bscCapacity(lie) }));

export const RESTAURANT = { a: 0.7, b: 0.5, epsilon: 0.1 };
/** Of 100 newcomers after one meal at each place. */
export const firstVisits = () => { const { a, b } = RESTAURANT, r = (x: number) => Math.round(x * 100); return { stuck: r((1 - a) * b), other: 100 - r((1 - a) * b) }; };
/** Good meals missed per 100: stuck at B for ever, or at A but choosing at random one time in ten. */
export const mealsMissed = () => { const { a, b, epsilon } = RESTAURANT; return { stuck: 100 * (a - b), curious: 100 * epsilon * 0.5 * (a - b) }; };
