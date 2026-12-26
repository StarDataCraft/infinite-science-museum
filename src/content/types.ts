import type { ExhibitId } from '../engine/record';
import type { Job } from '../engine/run';

/** Text in the museum's three languages. Japanese may carry furigana as {漢字|かんじ}; Chinese is simplified. */
export interface Bi { en: string; ja: string; zh: string }

export type Guess = 'increase' | 'decrease' | 'same' | 'unsure';
export type Outcome = Exclude<Guess, 'unsure'>;

export interface InquiryResult { before: number; after: number; seeds?: number[] }
export interface Inquiry<C> {
  id: string;
  question: Bi;
  metric: Bi;
  beforeLabel: Bi;
  afterLabel: Bi;
  unit: Bi;
  digits: number;
  /** Relative change below this counts as "about the same". */
  tolerance: number;
  /** The two configurations that are compared; `after` can be opened in the room. */
  before: C;
  after: C;
  run(before: C, after: C): Job<InquiryResult>;
  method: string;
  explain: Bi;
  wonder: Bi;
}

export interface Measured { label: Bi; value: string; ok: boolean }
export interface Challenge<C> {
  id: string;
  title: Bi;
  goal: Bi;
  hint: Bi;
  check(c: C): Job<Measured[]>;
}

export interface MathNote { title: Bi; body: Bi; tex: string[] }

export interface ExhibitContent<C> {
  id: ExhibitId;
  name: Bi;
  question: Bi;
  teaser: Bi;
  guide: Bi[];
  inquiries: Inquiry<C>[];
  ideas: { title: Bi; body: Bi }[];
  challenges: Challenge<C>[];
  math: MathNote[];
  open: Bi[];
  cautions: Bi[];
  references: string[];
}

export function outcome(r: InquiryResult, tolerance: number): Outcome {
  if (r.before === r.after) return 'same';
  if (r.after === Infinity) return 'increase';
  if (r.before === Infinity) return 'decrease';
  const rel = (r.after - r.before) / Math.max(Math.abs(r.before), 1e-9);
  return Math.abs(rel) <= tolerance ? 'same' : rel > 0 ? 'increase' : 'decrease';
}
