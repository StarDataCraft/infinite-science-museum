import { RNG_NAME } from './rng';

export const SOFTWARE = { name: 'The Infinite Science Museum', version: '1.0.0' } as const;
export const RECORD_SCHEMA = 'infinite-science-museum/record@1';

export type ExhibitId = 'chaos' | 'information' | 'exploration';
export type Cell = number | string | boolean | null;

/** Everything needed to understand and re-run one experiment. */
export interface ExperimentRecord {
  schema: typeof RECORD_SCHEMA;
  software: { name: string; version: string };
  exhibit: ExhibitId;
  experiment: string;
  /** Deterministic runs have no seeds; stochastic runs always list theirs. */
  kind: 'deterministic' | 'stochastic';
  method: string;
  rng: string | null;
  seeds: number[] | null;
  config: Record<string, unknown>;
  /** Settings of this run beyond the exhibit configuration, e.g. grid size. */
  settings: Record<string, Cell>;
  summary: Record<string, Cell>;
  columns: string[];
  rows: Cell[][];
  createdAt: string;
}

export function makeRecord(r: Omit<ExperimentRecord, 'schema' | 'software' | 'createdAt' | 'rng'>): ExperimentRecord {
  return {
    schema: RECORD_SCHEMA,
    software: { ...SOFTWARE },
    createdAt: new Date().toISOString(),
    rng: r.kind === 'stochastic' ? RNG_NAME : null,
    ...r,
    config: structuredClone(r.config),
  };
}

const csvCell = (v: Cell) => {
  if (v === null) return '';
  const s = String(v);
  // Guard against spreadsheet formula execution for text cells.
  const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** CSV with a `#` metadata header, so the file alone is enough to reproduce the run. */
export function toCSV(r: ExperimentRecord): string {
  const meta = [
    `# ${r.software.name} ${r.software.version}`,
    `# exhibit: ${r.exhibit}`,
    `# experiment: ${r.experiment}`,
    `# kind: ${r.kind}`,
    `# method: ${r.method}`,
    `# rng: ${r.rng ?? 'none (deterministic)'}`,
    `# seeds: ${r.seeds ? JSON.stringify(r.seeds) : 'none'}`,
    `# config: ${JSON.stringify(r.config)}`,
    `# settings: ${JSON.stringify(r.settings)}`,
    `# summary: ${JSON.stringify(r.summary)}`,
    `# created: ${r.createdAt}`,
  ].map((l) => l.replace(/[\r\n]+/g, ' '));
  return [...meta, r.columns.map(csvCell).join(','), ...r.rows.map((x) => x.map(csvCell).join(','))].join('\n') + '\n';
}

export const toJSON = (r: ExperimentRecord) => JSON.stringify(r, null, 2);

export function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
