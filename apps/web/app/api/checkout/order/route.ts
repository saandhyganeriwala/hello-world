import { createOrder, defaultDeps } from "@/lib/commerce/service";
import { rateLimit, clientKey } from "@/lib/commerce/ratelimit";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!rateLimit(`order:${clientKey(req)}`, 10, 60_000)) return Response.json({ error: "Too many requests." }, { status: 429 });
  let body: any = {};
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
  // Note: any amount in the body is ignored; the server sets the price.
  const r = await createOrder(defaultDeps(), { email: body.email, entity: body.entity, gstin: body.gstin });
  return r.ok ? Response.json(r, { headers: { "Cache-Control": "no-store" } }) : Response.json({ error: r.error }, { status: r.status });
}
