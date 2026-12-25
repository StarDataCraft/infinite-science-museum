/**
 * Long computations are generators that yield their progress (0..1) and return a result.
 * `runSync` serves tests; `runChunked` serves the page without freezing it.
 */
export type Job<T> = Generator<number, T, void>;

export function runSync<T>(job: Job<T>): T {
  for (;;) { const s = job.next(); if (s.done) return s.value; }
}

export class Cancelled extends Error {}

export async function runChunked<T>(job: Job<T>, onProgress?: (p: number) => void, signal?: AbortSignal, budgetMs = 14): Promise<T> {
  for (;;) {
    const t0 = performance.now();
    let p = 0;
    while (performance.now() - t0 < budgetMs) {
      const s = job.next();
      if (s.done) { onProgress?.(1); return s.value; }
      p = s.value;
    }
    onProgress?.(p);
    await new Promise<void>((r) => setTimeout(r, 0));
    if (signal?.aborted) throw new Cancelled('cancelled');
  }
}
