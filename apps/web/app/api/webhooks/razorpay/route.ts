import { handleWebhook, defaultDeps } from "@/lib/commerce/service";
import { rateLimit, clientKey } from "@/lib/commerce/ratelimit";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!rateLimit(`wh:${clientKey(req)}`, 120, 60_000)) return new Response("rate limited", { status: 429 });
  const raw = await req.text(); // raw body is required for signature verification
  if (raw.length > 1_000_000) return new Response("too large", { status: 413 });
  const r = await handleWebhook(defaultDeps(), raw, req.headers.get("x-razorpay-signature"), req.headers.get("x-razorpay-event-id"));
  return new Response(r.body, { status: r.status });
}
