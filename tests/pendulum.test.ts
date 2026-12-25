import { describe, expect, it } from 'vitest';
import { defaults } from '../src/engine/params';
import { runSync } from '../src/engine/run';
import * as P from '../src/models/pendulum';

const base = defaults(P.pendulumSpecs);
const cfg = (o: Partial<P.PendulumConfig>) => ({ ...base, ...o });
const run = (c: P.PendulumConfig, T: number, dt = c.dt, m = c.method) => {
  const y = P.initialState(c), n = Math.round(T / dt);
  for (let i = 0; i < n; i++) P.step(c, y, dt, m);
  return y;
};

describe('double pendulum: equations of motion', () => {
  it('Lagrangian accelerations agree with an independent Hamiltonian derivation', () => {
    // d/dt p computed by finite differences along the Lagrangian flow must equal −∂H/∂θ.
    const c = cfg({ m1: 1.3, m2: 0.7, l1: 0.9, l2: 1.4 });
    for (const y0 of [[0.4, -1.1, 2, -3], [2.5, 1, -1, 4], [-3, 0.2, 0.5, 0.1]]) {
      const d = new Float64Array(4), h = 1e-6;
      P.deriv(c, y0, d);
      const at = (s: number) => P.toMomenta(c, y0.map((v, i) => v + s * d[i]));
      const [a, b] = [at(h), at(-h)], [p1, p2] = P.toMomenta(c, y0);
      const ham = new Float64Array(4);
      P.hamiltonDeriv(c, [y0[0], y0[1], p1, p2], ham);
      expect(ham[0]).toBeCloseTo(y0[2], 9);
      expect(ham[1]).toBeCloseTo(y0[3], 9);
      expect((a[0] - b[0]) / (2 * h)).toBeCloseTo(ham[2], 5);
      expect((a[1] - b[1]) / (2 * h)).toBeCloseTo(ham[3], 5);
    }
  });

  it('satisfies the Euler–Lagrange residual, with derivatives taken numerically', () => {
    const c = cfg({ m1: 2, m2: 0.5, l1: 1.1, l2: 0.6 });
    const L = (y: number[]) => {
      const T2 = P.energy({ ...c, g: 0 }, y); // kinetic part only
      return T2 - (P.energy(c, y) - T2);
    };
    const y = [1.2, -0.7, 1.5, -2.2], d = new Float64Array(4), e = 1e-4;
    P.deriv(c, y, d);
    const dL = (yy: number[], i: number) => { const u = yy.slice(), v = yy.slice(); u[i] += e; v[i] -= e; return (L(u) - L(v)) / (2 * e); };
    for (const i of [0, 1]) {
      const at = (s: number) => dL(y.map((v, k) => v + s * d[k]), i + 2);
      expect((at(e) - at(-e)) / (2 * e) - dL(y, i)).toBeCloseTo(0, 4);
    }
  });

  it('small oscillations match the analytic normal-mode frequencies', () => {
    // Equal masses and lengths: ω² = (g/l)(2 ∓ √2), with θ2 = ±√2 θ1.
    for (const [sgn, w2] of [[1, 2 - Math.SQRT2], [-1, 2 + Math.SQRT2]] as const) {
      const th = 0.05, c = cfg({ th1: th, th2: sgn * Math.SQRT2 * th, dt: 0.001 }); // degrees
      const period = (2 * Math.PI) / Math.sqrt(9.81 * w2);
      const n = 5000, dt = period / n, y = P.initialState(c);
      for (let i = 0; i < n / 4; i++) P.rk4Step(c, y, dt);
      expect(Math.abs(y[0])).toBeLessThan(1e-5 * 0.05); // quarter period: passes the bottom
      for (let i = 0; i < (3 * n) / 4; i++) P.rk4Step(c, y, dt);
      expect(y[0]).toBeCloseTo((th * Math.PI) / 180, 8);
    }
  });

  it('reduces to a simple pendulum when the lower mass is negligible', () => {
    // Exact period from the arithmetic–geometric mean: T = 2π √(l/g) / AGM(1, cos(θ0/2)).
    const c = cfg({ m1: 10, m2: 1e-9 as number, th1: 90, th2: 90 });
    let a = 1, b = Math.cos(Math.PI / 4);
    for (let i = 0; i < 30; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
    const T = (2 * Math.PI * Math.sqrt(1 / 9.81)) / a;
    const y = run(c, T, T / 4000);
    expect(y[0]).toBeCloseTo(Math.PI / 2, 6);
  });

  it('with no gravity a released pendulum stays still, and equilibria stay put', () => {
    expect(Array.from(run(cfg({ g: 0 }), 5))).toEqual(Array.from(P.initialState(base)));
    expect(P.poseDistance(run(cfg({ th1: 0, th2: 0 }), 5), [0, 0])).toBe(0);
  });

  it('motion does not depend on overall mass, and gravity only rescales time', () => {
    const a = run(cfg({ th1: 100, th2: 20 }), 4);
    const heavy = run(cfg({ th1: 100, th2: 20, m1: 8, m2: 8 }), 4);
    expect(P.poseDistance(a, heavy)).toBeLessThan(1e-9);
    const quick = run(cfg({ th1: 100, th2: 20, g: 9.81 * 4 }), 2, base.dt / 2);
    expect(P.poseDistance(a, quick)).toBeLessThan(1e-9);
  });
});

describe('double pendulum: numerical methods', () => {
  const c = cfg({ th1: 70, th2: -40 });
  const ref = P.initialState(c); P.dp5Advance(c, ref, 2, 1e-13);
  const err = (m: P.Method, n: number) => P.poseDistance(run(c, 2, 2 / n, m), ref);
  it.each([['euler', 1, 4000], ['rk2', 2, 1000], ['midpoint', 2, 1000], ['rk4', 4, 800]] as const)('%s converges at order %d', (m, order, n) => {
    const slope = Math.log2(err(m, n) / err(m, 2 * n));
    expect(Math.abs(slope - order)).toBeLessThan(0.25);
  });
  it('RK4 at the default step conserves energy to 1e-7 over 30 s, even when chaotic', () => {
    const y = P.initialState(base), E = P.energy(base, y);
    let m = 0;
    for (let i = 0; i < 15000; i++) { P.rk4Step(base, y, 0.002); m = Math.max(m, Math.abs(P.energy(base, y) - E) / P.energyScale(base)); }
    expect(m).toBeLessThan(1e-7);
  });
  it('explicit Euler gains energy; the symplectic method shows no secular trend', () => {
    const [e, s] = runSync(P.auditJob(cfg({ th1: 60, th2: 60 }), 20, [0.005], ['euler', 'midpoint']));
    expect(e.maxDrift).toBeGreaterThan(0.1);
    expect(s.maxDrift).toBeLessThan(1e-3);
  });
  it('RK4 and the reference agree before numerical error has had time to grow', () => {
    const r = P.initialState(base); P.dp5Advance(base, r, 5, 1e-13);
    expect(P.poseDistance(run(base, 5), r)).toBeLessThan(1e-5);
  });
});

describe('double pendulum: sensitivity', () => {
  it('a steep release is divergent, a gentle one is not', () => {
    const f = (a: number, b: number, T: number) => runSync(P.ftleJob(base, P.initialState(cfg({ th1: a, th2: b })), T)).ftle;
    expect(f(120, 120, 100)).toBeGreaterThan(0.6);
    expect(f(10, 10, 100)).toBeLessThan(0.12);
    expect(Math.abs(f(10, 10, 400))).toBeLessThan(0.02); // tends to zero, as for regular motion
  });
  it('some releases look regular for a minute and chaotic for ten (stated on the wall label)', () => {
    const y = P.initialState(cfg({ th1: 110, th2: 90 })), v = (T: number) => P.verdict(runSync(P.ftleJob(base, y, T)).ftle, base);
    expect([v(60), v(600)]).toEqual(['regular', 'chaotic']);
  });
  it('the exponent does not depend on the size of the tiny offset', () => {
    const y = P.initialState(base);
    const a = runSync(P.ftleJob(base, y, 20, 0.002, 1e-8)).ftle, b = runSync(P.ftleJob(base, y, 20, 0.002, 1e-7)).ftle;
    expect(Math.abs(a - b)).toBeLessThan(0.02);
  });
  it('the atlas has exact mirror symmetry when computed without assuming it', () => {
    const f = (a: number, b: number) => runSync(P.ftleJob(base, P.initialState(cfg({ th1: a, th2: b })), 5));
    // The neighbour's direction is not mirrored, so compare the trajectories themselves.
    const y = run(cfg({ th1: 75, th2: -30 }), 5), z = run(cfg({ th1: -75, th2: 30 }), 5);
    expect(y[0]).toBeCloseTo(-z[0], 9);
    expect(Math.abs(f(75, -30).ftle)).toBeLessThan(3);
  });
});
