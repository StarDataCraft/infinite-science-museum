/**
 * sin and cos built only from + − ×, which IEEE 754 fixes to the last bit.
 *
 * JavaScript lets each engine round Math.sin and Math.cos differently. A last-digit difference is
 * harmless in most programs, but chaotic motion amplifies it until two browsers disagree completely.
 * With these versions the same configuration gives the same trajectory everywhere.
 * Polynomials and argument reduction follow fdlibm (Sun Microsystems, 1993; freely distributable).
 * Intended for |x| below about 10^5.
 */
const INV = 6.36619772367581382433e-1, P1 = 1.57079632673412561417, P2 = 6.0771005063039659766e-11, P2T = 2.02226624879595063154e-21;
const S1 = -1.66666666666666324348e-1, S2 = 8.33333333332248946124e-3, S3 = -1.98412698298579493134e-4, S4 = 2.75573137070700676789e-6, S5 = -2.50507602534068634195e-8, S6 = 1.58969099521155010221e-10;
const C1 = 4.16666666666666019037e-2, C2 = -1.38888888888741095749e-3, C3 = 2.48015872894767294178e-5, C4 = -2.75573143513906633035e-7, C5 = 2.0875723212981748279e-9, C6 = -1.13596475577881948265e-11;

const ks = (x: number, y: number) => {
  const z = x * x, v = z * x, r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return x - (z * (0.5 * y - v * r) - y - v * S1);
};
const kc = (x: number, y: number) => {
  const z = x * x, r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6))))), h = 0.5 * z, w = 1 - h;
  return w + (1 - w - h + (z * r - x * y));
};
/** quarter = 0 for sin, 1 for cos. */
function trig(x: number, quarter: number): number {
  if (!Number.isFinite(x)) return NaN;
  const n = Math.floor(x * INV + 0.5), t = x - n * P1, w = n * P2, r = t - w, e = n * P2T - (t - r - w);
  const y0 = r - e, y1 = r - y0 - e, q = (((n + quarter) % 4) + 4) % 4;
  return q === 0 ? ks(y0, y1) : q === 1 ? kc(y0, y1) : q === 2 ? -ks(y0, y1) : -kc(y0, y1);
}
export const sin = (x: number) => trig(x, 0);
export const cos = (x: number) => trig(x, 1);
