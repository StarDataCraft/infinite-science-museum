import { EXHIBIT_IDS, SPECS } from '../content';
import type { Guess, Outcome } from '../content/types';
import { sanitize } from '../engine/params';
import { RECORD_SCHEMA, SOFTWARE, type ExhibitId, type ExperimentRecord } from '../engine/record';

export const NOTEBOOK_SCHEMA = 'infinite-science-museum/notebook@1';
export const STORAGE_KEY = 'infinite-science-museum.notebook';
export const MODES = ['play', 'understand', 'research'] as const;
export type Mode = (typeof MODES)[number];

export interface Prediction { inquiry: string; guess: Guess; outcome: Outcome }
export interface Entry {
  id: string;
  createdAt: string;
  exhibit: ExhibitId;
  mode: Mode;
  config: Record<string, unknown>;
  prediction: Prediction | null;
  observation: string;
  interpretation: string;
  questions: string;
  record: ExperimentRecord | null;
  /** True when the browser ran out of room and only settings and summary were kept. */
  rowsDropped?: boolean;
}

const GUESSES = ['increase', 'decrease', 'same', 'unsure'];
const str = (v: unknown, max = 20000) => (typeof v === 'string' ? v.slice(0, max) : '');
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function readRecord(v: unknown, exhibit: ExhibitId): ExperimentRecord | null {
  if (!obj(v) || v.schema !== RECORD_SCHEMA || v.exhibit !== exhibit || !Array.isArray(v.columns) || !Array.isArray(v.rows) || !obj(v.config) || !obj(v.summary) || !obj(v.settings) || !obj(v.software)) return null;
  if (!v.columns.every((c) => typeof c === 'string')) return null;
  const cell = (c: unknown) => c === null || ['number', 'string', 'boolean'].includes(typeof c);
  if (!v.rows.every((r) => Array.isArray(r) && r.length === (v.columns as string[]).length && r.every(cell))) return null;
  if (![v.summary, v.settings].every((o) => Object.values(o as object).every(cell))) return null;
  if (!['experiment', 'method', 'createdAt', 'kind'].every((k) => typeof v[k] === 'string')) return null;
  return v as unknown as ExperimentRecord;
}

/** Returns a safe entry, or null if it cannot be understood. */
export function readEntry(v: unknown): Entry | null {
  if (!obj(v) || typeof v.id !== 'string' || !v.id || !EXHIBIT_IDS.includes(v.exhibit as ExhibitId)) return null;
  const exhibit = v.exhibit as ExhibitId, p = v.prediction;
  const time = typeof v.createdAt === 'string' ? Date.parse(v.createdAt) : NaN;
  return {
    id: v.id.slice(0, 100),
    createdAt: new Date(Number.isFinite(time) ? time : 0).toISOString(),
    exhibit,
    mode: MODES.includes(v.mode as Mode) ? (v.mode as Mode) : 'play',
    config: sanitize(SPECS[exhibit], v.config),
    prediction: obj(p) && typeof p.inquiry === 'string' && GUESSES.includes(p.guess as string) && GUESSES.slice(0, 3).includes(p.outcome as string)
      ? { inquiry: p.inquiry, guess: p.guess as Guess, outcome: p.outcome as Outcome } : null,
    observation: str(v.observation), interpretation: str(v.interpretation), questions: str(v.questions),
    record: readRecord(v.record, exhibit),
    ...(v.rowsDropped === true ? { rowsDropped: true } : {}),
  };
}

export const serialize = (entries: Entry[]) => JSON.stringify({ schema: NOTEBOOK_SCHEMA, software: SOFTWARE, entries }, null, 1);

export function parseNotebook(textIn: string): { entries: Entry[]; skipped: number } {
  let v: unknown;
  try { v = JSON.parse(textIn); } catch { throw new Error('not-json'); }
  if (!obj(v) || v.schema !== NOTEBOOK_SCHEMA || !Array.isArray(v.entries)) throw new Error('not-notebook');
  const read = v.entries.map(readEntry);
  return { entries: read.filter((e): e is Entry => e !== null), skipped: read.filter((e) => e === null).length };
}

/** Entries already in the notebook always win, so an import can never overwrite notes. */
export function merge(mine: Entry[], theirs: Entry[]): { entries: Entry[]; added: number } {
  const ids = new Set(mine.map((e) => e.id)), fresh: Entry[] = [];
  for (const e of theirs) if (!ids.has(e.id)) { ids.add(e.id); fresh.push(e); }
  return { entries: [...mine, ...fresh].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), added: fresh.length };
}

export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void }
export type LoadResult = { entries: Entry[]; status: 'ok' | 'unavailable' | 'damaged' };

export function load(store: Store | null): LoadResult {
  if (!store) return { entries: [], status: 'unavailable' };
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (raw === null) return { entries: [], status: 'ok' };
    try {
      const r = parseNotebook(raw);
      if (r.skipped) store.setItem(`${STORAGE_KEY}.damaged`, raw);
      return { entries: r.entries, status: r.skipped ? 'damaged' : 'ok' };
    } catch {
      // Never destroy what we cannot read: keep a copy aside.
      store.setItem(`${STORAGE_KEY}.damaged`, raw);
      return { entries: [], status: 'damaged' };
    }
  } catch { return { entries: [], status: 'unavailable' }; }
}

/** Saves; if there is no room, drops raw rows from the newest entries first. Returns what was stored. */
export function save(store: Store | null, entries: Entry[]): { entries: Entry[]; ok: boolean } {
  if (!store) return { entries, ok: false };
  const put = (e: Entry[]) => { try { store.setItem(STORAGE_KEY, serialize(e)); return true; } catch { return false; } };
  if (put(entries)) return { entries, ok: true };
  let cur = entries;
  for (let i = 0; i < cur.length; i++) {
    const e = cur[i];
    if (!e.record?.rows.length) continue;
    cur = cur.map((x, j) => (j === i ? { ...x, record: { ...e.record!, rows: [] }, rowsDropped: true } : x));
    if (put(cur)) return { entries: cur, ok: true };
  }
  return { entries, ok: false };
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Settings and results that differ between two entries. */
export function compare(a: Entry, b: Entry): { group: 'config' | 'summary'; key: string; a: string; b: string }[] {
  const show = (v: unknown) => v === undefined ? '–' : typeof v === 'number' ? String(+v.toPrecision(6)) : typeof v === 'string' ? v : JSON.stringify(v);
  const diff = (group: 'config' | 'summary', x: Record<string, unknown>, y: Record<string, unknown>) =>
    [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])).map((key) => ({ group, key, a: show(x[key]), b: show(y[key]) }));
  return [...diff('config', a.config, b.config), ...diff('summary', a.record?.summary ?? {}, b.record?.summary ?? {})];
}
