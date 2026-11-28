/** Simple per-key fixed-window limiter for checkout/webhook endpoints (single instance; use a shared store when scaling). */
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const h = hits.get(key);
  if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return true; }
  h.n++;
  return h.n <= limit;
}
export const clientKey = (req: Request) => (req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local");
