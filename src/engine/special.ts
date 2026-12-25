/** Log-gamma (Lanczos, g = 7) and densities used to draw beliefs. */
const G = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  x -= 1;
  let a = G[0];
  for (let i = 1; i < 9; i++) a += G[i] / (x + i);
  const t = x + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
export const betaPdf = (x: number, a: number, b: number) =>
  Math.exp((a - 1) * Math.log(Math.max(x, 1e-12)) + (b - 1) * Math.log(Math.max(1 - x, 1e-12)) + lgamma(a + b) - lgamma(a) - lgamma(b));
export const normalPdf = (x: number, m: number, s: number) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
