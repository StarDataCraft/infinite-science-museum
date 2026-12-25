import { describe, expect, it } from 'vitest';
import { defaults } from '../src/engine/params';
import { makeRecord } from '../src/engine/record';
import { pendulumSpecs } from '../src/models/pendulum';
import * as N from '../src/notebook/store';

class Mem implements N.Store {
  m = new Map<string, string>();
  constructor(private limit = Infinity) {}
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { if (v.length > this.limit) throw new Error('QuotaExceededError'); this.m.set(k, v); }
}
const entry = (id: string, rows = 3, at = '2026-01-01T00:00:00.000Z'): N.Entry => ({
  id, createdAt: at, exhibit: 'chaos', mode: 'research', config: defaults(pendulumSpecs),
  prediction: { inquiry: 'chaos-eps', guess: 'unsure', outcome: 'increase' }, observation: '別れた', interpretation: 'x', questions: '?',
  record: makeRecord({ exhibit: 'chaos', experiment: 'e', kind: 'deterministic', method: 'm', seeds: null, config: {}, settings: {}, summary: { ftle: 1.4 }, columns: ['a'], rows: Array.from({ length: rows }, (_, i) => [i / 3]) }),
});

describe('notebook', () => {
  it('survives a save and reload unchanged', () => {
    const s = new Mem(), e = [entry('a'), entry('b')];
    expect(N.save(s, e).ok).toBe(true);
    expect(N.load(s)).toEqual({ entries: e, status: 'ok' });
  });
  it('works without storage, and says so', () => {
    expect(N.load(null).status).toBe('unavailable'); expect(N.save(null, [entry('a')]).ok).toBe(false);
  });
  it('keeps unreadable data aside instead of deleting it', () => {
    const s = new Mem(); s.m.set(N.STORAGE_KEY, '{broken');
    expect(N.load(s).status).toBe('damaged'); expect(s.getItem(`${N.STORAGE_KEY}.damaged`)).toBe('{broken');
  });
  it('when full, drops raw rows but keeps notes, and marks the entry', () => {
    const s = new Mem(6000), r = N.save(s, [entry('new', 2000), entry('old')]);
    expect(r.ok).toBe(true); expect(r.entries[0]).toMatchObject({ rowsDropped: true, observation: '別れた' });
    expect(r.entries[0].record!.summary).toEqual({ ftle: 1.4 }); expect(r.entries[1].record!.rows).toHaveLength(3);
    expect(N.load(s).entries).toEqual(r.entries);
  });
  it('import adds new entries, never overwrites, and skips nonsense', () => {
    const mine = [{ ...entry('a'), observation: 'mine' }];
    const file = JSON.parse(N.serialize([entry('a'), entry('c', 1, '2026-02-01T00:00:00.000Z')])); file.entries.push({ id: 5 }, null, { id: 'x', exhibit: 'gift-shop' });
    const p = N.parseNotebook(JSON.stringify(file)), m = N.merge(mine, p.entries);
    expect(p.skipped).toBe(3); expect(m.added).toBe(1); expect(m.entries.map((e) => e.id)).toEqual(['c', 'a']);
    expect(m.entries[1].observation).toBe('mine');
  });
  it('rejects files that are not notebooks and repairs hostile configurations', () => {
    expect(() => N.parseNotebook('nope')).toThrow('not-json'); expect(() => N.parseNotebook('{}')).toThrow('not-notebook');
    const e = N.readEntry({ ...entry('a'), config: { m1: -5, method: 'rm -rf', __proto__: { x: 1 } }, record: { schema: 'x' } })!;
    expect(e.config).toMatchObject({ m1: 0.1, method: 'rk4' }); expect(e.record).toBeNull();
  });
  it('compares two entries', () => {
    const b = entry('b'); b.config = { ...b.config, g: 1.62 }; b.record!.summary = { ftle: 0.6 };
    expect(N.compare(entry('a'), b)).toEqual([{ group: 'config', key: 'g', a: '9.81', b: '1.62' }, { group: 'summary', key: 'ftle', a: '1.4', b: '0.6' }]);
  });
});
