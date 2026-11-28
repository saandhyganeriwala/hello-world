import { requestRecovery, defaultDeps } from "@/lib/commerce/service";
import { rateLimit, clientKey } from "@/lib/commerce/ratelimit";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!rateLimit(`rec:${clientKey(req)}`, 5, 60_000)) return Response.json({ error: "Too many requests." }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  const r = await requestRecovery(defaultDeps(), body.email);
  return r.ok ? Response.json(r) : Response.json({ error: r.error }, { status: r.status });
}
