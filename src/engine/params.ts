/** Declarative numeric parameters: one source for sliders, validation, import and defaults. */
export interface Num { kind: 'num'; min: number; max: number; step: number; def: number; int?: boolean }
export interface Choice<T extends string = string> { kind: 'choice'; options: readonly T[]; def: T }
export interface NumList { kind: 'list'; min: number; max: number; minLen: number; maxLen: number; def: number[] }
export interface Text { kind: 'text'; maxLen: number; def: string }
export type Spec = Num | Choice | NumList | Text;
export type Specs = Record<string, Spec>;

export const num = (min: number, max: number, step: number, def: number): Num => ({ kind: 'num', min, max, step, def });
export const int = (min: number, max: number, def: number): Num => ({ kind: 'num', min, max, step: 1, def, int: true });
export const choice = <T extends string>(options: readonly T[], def: T): Choice<T> => ({ kind: 'choice', options, def });
export const list = (min: number, max: number, minLen: number, maxLen: number, def: number[]): NumList => ({ kind: 'list', min, max, minLen, maxLen, def });
export const text = (maxLen: number, def: string): Text => ({ kind: 'text', maxLen, def });

export type ConfigOf<S extends Specs> = {
  [K in keyof S]: S[K] extends Num ? number : S[K] extends Choice<infer T> ? T : S[K] extends NumList ? number[] : string;
};

export function defaults<S extends Specs>(specs: S): ConfigOf<S> {
  return sanitize(specs, {});
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Any input becomes a valid configuration. Missing or malformed values fall back to defaults. */
export function sanitize<S extends Specs>(specs: S, raw: unknown): ConfigOf<S> {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, s] of Object.entries(specs)) {
    const v = Object.prototype.hasOwnProperty.call(src, k) ? src[k] : undefined;
    if (s.kind === 'num') {
      let x = finite(v) ? Math.min(s.max, Math.max(s.min, v)) : s.def;
      if (s.int) x = Math.round(x);
      out[k] = x;
    } else if (s.kind === 'choice') {
      out[k] = typeof v === 'string' && s.options.includes(v) ? v : s.def;
    } else if (s.kind === 'text') {
      out[k] = typeof v === 'string' ? v.slice(0, s.maxLen) : s.def;
    } else {
      const ok = Array.isArray(v) && v.length >= s.minLen && v.length <= s.maxLen && v.every(finite);
      out[k] = (ok ? (v as number[]) : s.def).map((x) => Math.min(s.max, Math.max(s.min, x)));
    }
  }
  return out as ConfigOf<S>;
}
