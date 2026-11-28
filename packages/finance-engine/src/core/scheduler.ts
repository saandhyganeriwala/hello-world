/**
 * Cooperative chunked execution for simulations: yields to the event loop between chunks so the UI stays
 * responsive, reports progress and supports cancellation via AbortSignal. Works in browsers, Web Workers and Node.
 * (ADR-004 explains why this is used instead of a mandatory Worker for embeddable widgets.)
 */
export class Cancelled extends Error {
  constructor() { super("cancelled"); this.name = "Cancelled"; }
}

const yieldNow = () => new Promise<void>((res) => setTimeout(res, 0));

export async function runChunked(total: number, work: (i: number) => void, opts: { chunk?: number; signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {}): Promise<void> {
  const chunk = opts.chunk ?? 50;
  for (let i = 0; i < total; i++) {
    if (opts.signal?.aborted) throw new Cancelled();
    work(i);
    if ((i + 1) % chunk === 0) {
      opts.onProgress?.(i + 1, total);
      await yieldNow();
    }
  }
  opts.onProgress?.(total, total);
}
