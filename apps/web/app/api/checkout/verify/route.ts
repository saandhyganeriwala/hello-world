import { verifyCheckout, defaultDeps } from "@/lib/commerce/service";
import { rateLimit, clientKey } from "@/lib/commerce/ratelimit";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (!rateLimit(`verify:${clientKey(req)}`, 20, 60_000)) return Response.json({ error: "Too many requests." }, { status: 429 });
  let body: any = {};
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
  const r = await verifyCheckout(defaultDeps(), { orderId: body.razorpay_order_id ?? body.orderId, paymentId: body.razorpay_payment_id ?? body.paymentId, signature: body.razorpay_signature ?? body.signature });
  return r.ok ? Response.json(r, { headers: { "Cache-Control": "no-store" } }) : Response.json({ error: r.error }, { status: r.status });
}
