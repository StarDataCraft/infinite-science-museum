import katex from 'katex';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { parseRuby, plainText, reading } from '../content/ruby';
import type { Bi } from '../content/types';
import type { ConfigOf, Num, Specs } from '../engine/params';
import { Cancelled, runChunked, type Job } from '../engine/run';
import type { ExperimentRecord } from '../engine/record';
import type { Entry, Mode, Prediction } from '../notebook/store';

export const LANGS = ['zh', 'en', 'ja'] as const;
export type Lang = (typeof LANGS)[number];
/** Values for the HTML lang attribute, dates and speech. */
export const LOCALE: Record<Lang, string> = { zh: 'zh-CN', en: 'en-GB', ja: 'ja-JP' };
export const L = (en: string, ja: string, zh: string): Bi => ({ en, ja, zh });
/** Sentence end, so that no language borrows another's punctuation. */
export const STOP = L('. ', '。', '。');
export const OPEN = L(' “', '「', '“'), CLOSE = L('”', '」', '”'), GAP = L(' ', '', '');
/** Canvas text uses the same fonts as the page, whatever the language. */
export const canvasFont = (px: number) => `${px}px ${getComputedStyle(document.documentElement).getPropertyValue('--body') || 'sans-serif'}`;

export interface AppCtx {
  lang: Lang;
  still: boolean;
  saveEntry(e: Omit<Entry, 'id' | 'createdAt'>): boolean;
}
export const Ctx = createContext<AppCtx>({ lang: 'en', still: false, saveEntry: () => false });
export const useApp = () => useContext(Ctx);

/** Plain string for attributes: no furigana markup. */
export const useT = () => { const { lang } = useApp(); return useCallback((b: Bi) => plainText(b[lang]), [lang]); };

/** Text in the visitor's language, with furigana in Japanese. */
export function T({ v }: { v: Bi }) {
  const { lang } = useApp();
  if (lang !== 'ja') return <>{v[lang]}</>;
  return <>{parseRuby(v.ja).map((p, i) => typeof p === 'string' ? p : <ruby key={i}>{p.base}<rp>(</rp><rt>{p.kana}</rt><rp>)</rp></ruby>)}</>;
}

export function Tex({ src }: { src: string }) {
  const html = useMemo(() => katex.renderToString(src, { displayMode: true, throwOnError: false }), [src]);
  return <div className="tex" tabIndex={0} dangerouslySetInnerHTML={{ __html: html }} />;
}

/* ---------- Controls ---------- */
export function Slider({ label, spec, value, onChange, format, exact, hint }: {
  label: Bi; spec: Num; value: number; onChange(v: number): void; format?: (v: number) => string; exact?: boolean; hint?: Bi;
}) {
  const t = useT();
  const shown = format ? format(value) : String(value);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft);
    if (draft.trim() !== '' && Number.isFinite(v)) onChange(Math.min(spec.max, Math.max(spec.min, spec.int ? Math.round(v) : v)));
    setDraft(null);
  };
  return (
    <div className="field">
      <div className="field-top">
        <span><T v={label} /></span>
        {exact
          ? <input className="num" type="text" inputMode="decimal" aria-label={`${t(label)}, ${t(L('exact value', '{値|あたい}', '精确值'))}`} value={draft ?? String(value)}
              onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
          : <b className="val">{shown}</b>}
      </div>
      <input type="range" min={spec.min} max={spec.max} step={spec.step} value={value} aria-label={t(label)} aria-valuetext={shown}
        style={{ '--fill': `${((value - spec.min) / (spec.max - spec.min)) * 100}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <small><T v={hint} /></small>}
    </div>
  );
}

export function Choices<V extends string>({ label, value, options, onChange, hideLabel }: {
  label: Bi; value: V; options: readonly { v: V; label: Bi }[]; onChange(v: V): void; hideLabel?: boolean;
}) {
  const t = useT();
  return (
    <div className="field" role="group" aria-label={t(label)}>
      {!hideLabel && <div className="field-top"><span><T v={label} /></span></div>}
      <div className="choices">
        {options.map((o) => <button key={o.v} type="button" aria-pressed={o.v === value} onClick={() => onChange(o.v)}><T v={o.label} /></button>)}
      </div>
    </div>
  );
}

/** Typed setters for one exhibit's configuration. */
export type Patch<S extends Specs> = (p: Partial<ConfigOf<S>>) => void;

/* ---------- Canvas ---------- */
export function useCanvas(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null), fn = useRef(draw);
  fn.current = draw;
  const paint = useCallback(() => {
    const c = ref.current;
    if (!c) return;
    const r = c.getBoundingClientRect(), k = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(r.width * k), h = Math.round(r.height * k);
    if (!w || !h) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d')!;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, r.width, r.height);
    fn.current(g, r.width, r.height);
  }, []);
  useEffect(() => {
    const o = new ResizeObserver(paint);
    if (ref.current) o.observe(ref.current);
    return () => o.disconnect();
  }, [paint]);
  return { ref, paint };
}

export function useFrame(active: boolean, step: (dt: number) => void) {
  const fn = useRef(step);
  fn.current = step;
  useEffect(() => {
    if (!active) return;
    let id = 0, last = performance.now();
    const loop = (now: number) => { fn.current(Math.min(0.05, (now - last) / 1000)); last = now; id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [active]);
}

/* ---------- Long computations ---------- */
export function useJob() {
  const [progress, setProgress] = useState<number | null>(null);
  const ac = useRef<AbortController | null>(null);
  useEffect(() => () => ac.current?.abort(), []);
  const run = useCallback(async <R,>(job: Job<R>, done: (r: R) => void) => {
    ac.current?.abort();
    const mine = (ac.current = new AbortController());
    setProgress(0);
    try {
      const r = await runChunked(job, (p) => { if (!mine.signal.aborted) setProgress(p); }, mine.signal);
      if (mine.signal.aborted) return;
      done(r);
    } catch (e) { if (!(e instanceof Cancelled)) throw e; } finally { if (ac.current === mine) setProgress(null); }
  }, []);
  const cancel = useCallback(() => { ac.current?.abort(); setProgress(null); }, []);
  return { run, cancel, progress, busy: progress !== null };
}
export function RunButton({ job, onClick, children }: { job: ReturnType<typeof useJob>; onClick(): void; children: ReactNode }) {
  return job.busy
    ? <button type="button" className="primary running" onClick={job.cancel} style={{ '--p': `${(job.progress ?? 0) * 100}%` } as React.CSSProperties}><T v={L('Stop', 'やめる', '停止')} /> · {Math.round((job.progress ?? 0) * 100)}%</button>
    : <button type="button" className="primary" onClick={onClick}>{children}</button>;
}

/* ---------- Speech ---------- */
export function Speak({ lines }: { lines: Bi[] }) {
  const { lang } = useApp(), [on, setOn] = useState(false);
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  useEffect(() => () => synth?.cancel(), [synth, lang]);
  if (!synth) return null;
  const go = () => {
    synth.cancel();
    if (on) { setOn(false); return; }
    // Spoken Japanese uses the furigana, so no reading is ever guessed.
    const u = new SpeechSynthesisUtterance(lines.map((l) => (lang === 'ja' ? reading(l.ja) : l[lang])).join(' '));
    u.lang = lang === 'en' ? 'en-US' : LOCALE[lang];
    u.rate = 0.95;
    u.onend = u.onerror = () => setOn(false);
    setOn(true);
    synth.speak(u);
  };
  return (
    <button type="button" className="quiet speak" onClick={go} aria-pressed={on}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />{on ? <path d="M16 9.5l5 5m0-5l-5 5" /> : <path d="M15.5 9a4.2 4.2 0 010 6M18.3 6.5a8 8 0 010 11" />}
      </svg>
      <span><T v={on ? L('Stop', 'とめる', '停止') : L('Listen', '{聞|き}く', '朗读')} /></span>
    </button>
  );
}

/* ---------- What every room receives ---------- */
export interface RoomProps<C> {
  mode: Mode;
  config: C;
  patch(p: Partial<C>): void;
  setConfig(c: C): void;
  /** Offer an experiment for saving: opens the notebook card. */
  onSave(x: { record?: ExperimentRecord | null; prediction?: Prediction | null; observation?: string; config?: C }): void;
}
