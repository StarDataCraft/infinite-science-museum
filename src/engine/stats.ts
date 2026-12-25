export const mean = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return a.length ? s / a.length : NaN;
};

/** Sample standard deviation (n − 1). */
export const sd = (a: ArrayLike<number>) => {
  if (a.length < 2) return NaN;
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2;
  return Math.sqrt(s / (a.length - 1));
};

/** Two-sided 95% Student-t quantile, by Cornish–Fisher expansion around the normal quantile. */
export function t95(df: number): number {
  if (df < 1) return NaN;
  const exact = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262];
  if (df < 10) return exact[Math.floor(df) - 1];
  const z = 1.959963985;
  return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df * df);
}

export interface Summary { n: number; mean: number; sd: number; ciLow: number; ciHigh: number }

export function summarize(a: ArrayLike<number>): Summary {
  const n = a.length, m = mean(a), s = sd(a);
  const h = n > 1 ? (t95(n - 1) * s) / Math.sqrt(n) : NaN;
  return { n, mean: m, sd: s, ciLow: m - h, ciHigh: m + h };
}

export function linearFit(x: ArrayLike<number>, y: ArrayLike<number>) {
  const n = x.length, mx = mean(x), my = mean(y);
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (x[i] - mx) ** 2; sxy += (x[i] - mx) * (y[i] - my); syy += (y[i] - my) ** 2;
  }
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r2: syy > 0 ? (sxy * sxy) / (sxx * syy) : 1 };
}
