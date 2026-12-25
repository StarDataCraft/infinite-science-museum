/**
 * Ideal planar double pendulum: point masses, rigid massless rods, no friction.
 * State y = [θ1, θ2, ω1, ω2]; angles in radians from the downward vertical.
 */
import { choice, num, type ConfigOf } from '../engine/params';
import { linearFit } from '../engine/stats';
import type { Job } from '../engine/run';
import { cos, sin } from '../engine/trig';

export const METHODS = ['euler', 'rk2', 'rk4', 'midpoint', 'dp5'] as const;
export type Method = (typeof METHODS)[number];
export const METHOD_NAME: Record<Method, string> = {
  euler: 'Explicit Euler (order 1)',
  rk2: 'Explicit midpoint RK2 (order 2)',
  rk4: 'Classical Runge–Kutta RK4 (order 4)',
  midpoint: 'Implicit midpoint in canonical (θ, p), symplectic (order 2)',
  dp5: 'Adaptive Dormand–Prince 5(4), rtol = atol = 1e-11',
};

export const pendulumSpecs = {
  m1: num(0.1, 10, 0.1, 1),
  m2: num(0.1, 10, 0.1, 1),
  l1: num(0.2, 2, 0.05, 1),
  l2: num(0.2, 2, 0.05, 1),
  g: num(0, 30, 0.01, 9.81),
  /** Initial angles in degrees; pendulums are always released from rest. */
  th1: num(-180, 180, 0.1, 120),
  th2: num(-180, 180, 0.1, 120),
  /** log10 of the twin's extra lower-arm angle, in degrees. */
  logEps: num(-9, 1, 0.1, -3),
  method: choice(METHODS, 'rk4'),
  dt: num(0.0005, 0.05, 0.0005, 0.002),
} as const;
export type PendulumConfig = ConfigOf<typeof pendulumSpecs>;
export interface Phys { m1: number; m2: number; l1: number; l2: number; g: number }
export type State = Float64Array;

const D2R = Math.PI / 180;
export const initialState = (c: PendulumConfig, offsetDeg = 0): State =>
  Float64Array.of(c.th1 * D2R, (c.th2 + offsetDeg) * D2R, 0, 0);
/** Rounded to 12 digits because 10 ** x may differ in the last digit between browsers. */
export const epsDeg = (c: PendulumConfig) => Number((10 ** c.logEps).toPrecision(12));

export function deriv(p: Phys, y: ArrayLike<number>, out: Float64Array) {
  const { m1, m2, l1, l2, g } = p;
  const a = y[0], b = y[1], w1 = y[2], w2 = y[3];
  const d = a - b, s = sin(d), c = cos(d);
  const den = 2 * m1 + m2 - m2 * cos(2 * d);
  out[0] = w1;
  out[1] = w2;
  out[2] = (-g * (2 * m1 + m2) * sin(a) - m2 * g * sin(a - 2 * b) - 2 * s * m2 * (w2 * w2 * l2 + w1 * w1 * l1 * c)) / (l1 * den);
  out[3] = (2 * s * (w1 * w1 * l1 * (m1 + m2) + g * (m1 + m2) * cos(a) + w2 * w2 * l2 * m2 * c)) / (l2 * den);
}

export function energy(p: Phys, y: ArrayLike<number>): number {
  const { m1, m2, l1, l2, g } = p;
  const T = 0.5 * (m1 + m2) * (l1 * y[2]) ** 2 + 0.5 * m2 * (l2 * y[3]) ** 2 + m2 * l1 * l2 * y[2] * y[3] * cos(y[0] - y[1]);
  return T - (m1 + m2) * g * l1 * cos(y[0]) - m2 * g * l2 * cos(y[1]);
}

/**
 * Drift is reported relative to half the full potential-energy range, not to E itself:
 * E can be zero, which would make a ratio to E meaningless.
 */
export const energyScale = (p: Phys, y0?: ArrayLike<number>) => {
  const s = p.g * ((p.m1 + p.m2) * p.l1 + p.m2 * p.l2);
  return s > 0 ? s : Math.max(1e-12, y0 ? Math.abs(energy(p, y0)) : 1);
};

/** Canonical momenta. An independent (Hamiltonian) route to the same motion. */
export function toMomenta(p: Phys, y: ArrayLike<number>): [number, number] {
  const k = p.m2 * p.l1 * p.l2 * cos(y[0] - y[1]);
  return [(p.m1 + p.m2) * p.l1 * p.l1 * y[2] + k * y[3], p.m2 * p.l2 * p.l2 * y[3] + k * y[2]];
}

/** z = [θ1, θ2, p1, p2]; Hamilton's equations. Returns angular velocities in out[0..1]. */
export function hamiltonDeriv(p: Phys, z: ArrayLike<number>, out: Float64Array) {
  const { m1, m2, l1, l2, g } = p;
  const d = z[0] - z[1];
  const a = (m1 + m2) * l1 * l1, b = m2 * l1 * l2 * cos(d), c = m2 * l2 * l2, det = a * c - b * b;
  const w1 = (c * z[2] - b * z[3]) / det, w2 = (a * z[3] - b * z[2]) / det;
  const k = m2 * l1 * l2 * w1 * w2 * sin(d);
  out[0] = w1;
  out[1] = w2;
  out[2] = -k - (m1 + m2) * g * l1 * sin(z[0]);
  out[3] = k - m2 * g * l2 * sin(z[1]);
}

// Scratch space: these steppers run millions of times in the atlas.
const k1 = new Float64Array(4), k2 = new Float64Array(4), k3 = new Float64Array(4), k4 = new Float64Array(4);
const k5 = new Float64Array(4), k6 = new Float64Array(4), k7 = new Float64Array(4), tmp = new Float64Array(4), z0 = new Float64Array(4);

export function rk4Step(p: Phys, y: State, h: number) {
  deriv(p, y, k1);
  for (let i = 0; i < 4; i++) tmp[i] = y[i] + 0.5 * h * k1[i];
  deriv(p, tmp, k2);
  for (let i = 0; i < 4; i++) tmp[i] = y[i] + 0.5 * h * k2[i];
  deriv(p, tmp, k3);
  for (let i = 0; i < 4; i++) tmp[i] = y[i] + h * k3[i];
  deriv(p, tmp, k4);
  for (let i = 0; i < 4; i++) y[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
}

function midpointStep(p: Phys, y: State, h: number) {
  const [p1, p2] = toMomenta(p, y);
  z0[0] = y[0]; z0[1] = y[1]; z0[2] = p1; z0[3] = p2;
  hamiltonDeriv(p, z0, k1);
  // Fixed-point iteration for f evaluated at the midpoint.
  for (let it = 0; it < 60; it++) {
    for (let i = 0; i < 4; i++) tmp[i] = z0[i] + 0.5 * h * k1[i];
    hamiltonDeriv(p, tmp, k2);
    let e = 0;
    for (let i = 0; i < 4; i++) { e = Math.max(e, Math.abs(k2[i] - k1[i]) * h); k1[i] = k2[i]; }
    if (e < 1e-14) break;
  }
  for (let i = 0; i < 4; i++) tmp[i] = z0[i] + h * k1[i];
  hamiltonDeriv(p, tmp, k2);
  y[0] = tmp[0]; y[1] = tmp[1]; y[2] = k2[0]; y[3] = k2[1];
}

/** Advance exactly `T` with adaptive Dormand–Prince 5(4). */
export function dp5Advance(p: Phys, y: State, T: number, tol = 1e-11) {
  let t = 0, h = Math.min(T, 0.005), steps = 0;
  while (T - t > 1e-15 * Math.max(1, T)) {
    if (++steps > 5e6) throw new Error('step limit reached');
    h = Math.min(h, T - t);
    deriv(p, y, k1);
    for (let i = 0; i < 4; i++) tmp[i] = y[i] + h * (k1[i] / 5);
    deriv(p, tmp, k2);
    for (let i = 0; i < 4; i++) tmp[i] = y[i] + h * ((3 / 40) * k1[i] + (9 / 40) * k2[i]);
    deriv(p, tmp, k3);
    for (let i = 0; i < 4; i++) tmp[i] = y[i] + h * ((44 / 45) * k1[i] - (56 / 15) * k2[i] + (32 / 9) * k3[i]);
    deriv(p, tmp, k4);
    for (let i = 0; i < 4; i++) tmp[i] = y[i] + h * ((19372 / 6561) * k1[i] - (25360 / 2187) * k2[i] + (64448 / 6561) * k3[i] - (212 / 729) * k4[i]);
    deriv(p, tmp, k5);
    for (let i = 0; i < 4; i++) tmp[i] = y[i] + h * ((9017 / 3168) * k1[i] - (355 / 33) * k2[i] + (46732 / 5247) * k3[i] + (49 / 176) * k4[i] - (5103 / 18656) * k5[i]);
    deriv(p, tmp, k6);
    for (let i = 0; i < 4; i++) tmp[i] = y[i] + h * ((35 / 384) * k1[i] + (500 / 1113) * k3[i] + (125 / 192) * k4[i] - (2187 / 6784) * k5[i] + (11 / 84) * k6[i]);
    deriv(p, tmp, k7);
    let err = 0;
    for (let i = 0; i < 4; i++) {
      const e = h * ((71 / 57600) * k1[i] - (71 / 16695) * k3[i] + (71 / 1920) * k4[i] - (17253 / 339200) * k5[i] + (22 / 525) * k6[i] - (1 / 40) * k7[i]);
      err = Math.max(err, Math.abs(e) / (tol * (1 + Math.max(Math.abs(y[i]), Math.abs(tmp[i])))));
    }
    if (err <= 1) { t += h; y.set(tmp); }
    // Single precision hides last-digit differences in Math.pow between browsers.
    h *= Math.fround(Math.min(5, Math.max(0.2, 0.9 * Math.pow(Math.max(err, 1e-10), -0.2))));
  }
}

export function step(p: Phys, y: State, h: number, method: Method) {
  switch (method) {
    case 'euler': deriv(p, y, k1); for (let i = 0; i < 4; i++) y[i] += h * k1[i]; break;
    case 'rk2':
      deriv(p, y, k1);
      for (let i = 0; i < 4; i++) tmp[i] = y[i] + 0.5 * h * k1[i];
      deriv(p, tmp, k2);
      for (let i = 0; i < 4; i++) y[i] += h * k2[i];
      break;
    case 'rk4': rk4Step(p, y, h); break;
    case 'midpoint': midpointStep(p, y, h); break;
    case 'dp5': dp5Advance(p, y, h); break;
  }
}

const wrap = (x: number) => x - 2 * Math.PI * Math.round(x / (2 * Math.PI));
/** Distance between two poses, in radians: √(Δθ1² + Δθ2²), each difference taken the short way round. */
export const poseDistance = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.sqrt(wrap(a[0] - b[0]) ** 2 + wrap(a[1] - b[1]) ** 2);

/** Separation at which the twins count as "parted": 0.5 rad ≈ 29°. */
export const PARTED = 0.5;

/** First time the twins are PARTED, or null if they never are within T. */
export function partingTime(c: PendulumConfig, T: number, dt = c.dt, threshold = PARTED): number | null {
  const a = initialState(c), b = initialState(c, epsDeg(c)), n = Math.round(T / dt);
  for (let i = 1; i <= n; i++) {
    step(c, a, dt, c.method); step(c, b, dt, c.method);
    if (poseDistance(a, b) > threshold) return i * dt;
  }
  return null;
}

export interface Growth { t: number[]; lambda: number[]; ftle: number; perTau: number[] }

/**
 * Finite-time Lyapunov exponent (Benettin et al. 1980): follow a neighbour at distance d0,
 * and every `tau` seconds record its growth and pull it back to d0.
 * Velocities are divided by √(g/l1) so all four components are dimensionless.
 */
export function* ftleJob(phys: Phys, y0: State, T: number, h = 0.005, d0 = 1e-8, tau = 0.25): Job<Growth> {
  const ws = Math.sqrt(Math.max(phys.g, 1e-6) / phys.l1);
  const a = Float64Array.from(y0), b = Float64Array.from(y0);
  // A fixed generic direction: no component is zero, so growth is not missed by symmetry.
  const dir = [0.5, -0.5, 0.5, 0.5];
  for (let i = 0; i < 4; i++) b[i] += d0 * dir[i] * (i > 1 ? ws : 1);
  const per = Math.max(1, Math.round(tau / h)), blocks = Math.max(1, Math.round(T / (per * h)));
  let sum = 0;
  const t: number[] = [], lambda: number[] = [], perTau: number[] = [];
  for (let k = 1; k <= blocks; k++) {
    for (let j = 0; j < per; j++) { rk4Step(phys, a, h); rk4Step(phys, b, h); }
    const d = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + ((b[2] - a[2]) / ws) ** 2 + ((b[3] - a[3]) / ws) ** 2);
    const gk = Math.log(d / d0);
    sum += gk;
    for (let i = 0; i < 4; i++) b[i] = a[i] + ((b[i] - a[i]) * d0) / d;
    t.push(k * per * h); lambda.push(sum / (k * per * h)); perTau.push(gk / (per * h));
    if (k % 8 === 0) yield k / blocks;
  }
  return { t, lambda, ftle: lambda[lambda.length - 1], perTau };
}

/** Deliberately cautious wording: a finite run can suggest chaos or regularity but never prove either. */
export function verdict(ftle: number, phys: Phys): 'regular' | 'unclear' | 'chaotic' {
  const x = ftle / Math.sqrt(Math.max(phys.g, 1e-6) / phys.l1);
  return x > 0.12 ? 'chaotic' : x < 0.06 ? 'regular' : 'unclear';
}

/** Fit ln(separation) against time while the gap is still small. */
export function fitGrowth(t: number[], sep: number[], cap = 0.1) {
  const x: number[] = [], y: number[] = [];
  for (let i = 0; i < t.length; i++) {
    if (sep[i] > cap) break;
    if (sep[i] > 0) { x.push(t[i]); y.push(Math.log(sep[i])); }
  }
  return x.length > 10 ? linearFit(x, y) : null;
}

export interface Atlas { n: number; ftle: Float64Array; T: number }

/**
 * Atlas of finite-time divergence over all release angles (from rest).
 * Mirror symmetry (θ1, θ2) → (−θ1, −θ2) is exact, so only half the cells are computed.
 */
export function* atlasJob(phys: Phys, n: number, T: number): Job<Atlas> {
  const out = new Float64Array(n * n);
  const total = Math.ceil((n * n) / 2);
  for (let idx = 0; idx < total; idx++) {
    const i = idx % n, j = Math.floor(idx / n);
    const y0 = Float64Array.of(cellAngle(i, n) * D2R, cellAngle(j, n) * D2R, 0, 0);
    const job = ftleJob(phys, y0, T, 0.01, 1e-8, 0.25);
    let r = job.next();
    while (!r.done) r = job.next();
    out[idx] = out[n * n - 1 - idx] = r.value.ftle;
    yield (idx + 1) / total;
  }
  return { n, ftle: out, T };
}
/** Centre of cell i, in degrees, over [−180, 180]. */
export const cellAngle = (i: number, n: number) => -180 + (360 * (i + 0.5)) / n;

export interface AuditRow { method: Method; dt: number; maxDrift: number; poseError: number; horizon: number | null }

/** Same start, different arithmetic. Error is measured against tight-tolerance DP5. */
export function* auditJob(c: PendulumConfig, T: number, dts: number[], methods: Method[]): Job<AuditRow[]> {
  const sample = 0.1, ns = Math.round(T / sample);
  const ref: State[] = [initialState(c)];
  for (let i = 1; i <= ns; i++) {
    const y = Float64Array.from(ref[i - 1]);
    dp5Advance(c, y, sample, 1e-13);
    ref.push(y);
    if (i % 10 === 0) yield (0.2 * i) / ns;
  }
  const rows: AuditRow[] = [], total = dts.length * methods.length;
  const E0 = energy(c, ref[0]), scale = energyScale(c, ref[0]);
  for (const method of methods) for (const dt of dts) {
    const y = initialState(c), per = Math.max(1, Math.round(sample / dt)), h = sample / per;
    let maxDrift = 0, horizon: number | null = null, err = 0;
    for (let i = 1; i <= ns; i++) {
      for (let k = 0; k < per; k++) step(c, y, h, method);
      if (!Number.isFinite(y[0]) || Math.abs(y[2]) > 1e6) { maxDrift = Infinity; err = Math.PI; horizon ??= i * sample; break; }
      maxDrift = Math.max(maxDrift, Math.abs(energy(c, y) - E0) / scale);
      err = poseDistance(y, ref[i]);
      if (horizon === null && err > 0.1) horizon = i * sample;
      if (i % 20 === 0) yield 0.2 + (0.8 * (rows.length + i / ns)) / total;
    }
    rows.push({ method, dt: h, maxDrift, poseError: err, horizon });
  }
  return rows;
}
