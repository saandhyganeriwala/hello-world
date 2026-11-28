import { mockPay, defaultDeps } from "@/lib/commerce/service";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Development only (COMMERCE_MODE=mock): returns what a successful Razorpay Checkout would hand the browser. */
export async function POST(req: Request) {
  const d = defaultDeps();
  if (d.cfg.mode !== "mock") return Response.json({ error: "Not available." }, { status: 404 });
  const { orderId } = await req.json().catch(() => ({}));
  if (!orderId || !d.store.getOrder(String(orderId))) return Response.json({ error: "Order not found." }, { status: 404 });
  return Response.json(mockPay(d, String(orderId)));
}
