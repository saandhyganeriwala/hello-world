/**
 * Commerce operations. Every amount comes from server configuration; browser-supplied amounts are ignored.
 * Payment success requires: valid signature AND (in Razorpay modes) the payment fetched from Razorpay is captured,
 * for the expected order, amount and currency. Events are idempotent by id.
 */
import { loadConfig, orderAmountPaise, type CommerceConfig } from "./config";
import { Store, type Order } from "./store";
import { verifyPaymentSignature, verifyWebhookSignature, signToken, verifyToken, hmacHex, randomId } from "./crypto";
import { sendEmail } from "./email";

export const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,24}$/i;

export interface Deps { cfg: CommerceConfig; store: Store; fetchImpl?: typeof fetch; now?: () => number }
export const defaultDeps = (): Deps => { const cfg = loadConfig(); return { cfg, store: new Store(cfg.dataDir) }; };

const auth = (c: CommerceConfig) => "Basic " + Buffer.from(`${c.keyId}:${c.keySecret}`).toString("base64");

export async function createOrder(d: Deps, input: { email?: unknown; entity?: unknown; gstin?: unknown }) {
  const { cfg, store } = d;
  if (cfg.mode === "disabled") return { ok: false as const, status: 503, error: "Checkout is not enabled on this deployment." };
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const entity = typeof input.entity === "string" ? input.entity.trim().slice(0, 140) : "";
  const gstin = typeof input.gstin === "string" && input.gstin.trim() ? input.gstin.trim().toUpperCase() : null;
  if (!EMAIL_RE.test(email)) return { ok: false as const, status: 400, error: "Enter a valid email address." };
  if (!entity) return { ok: false as const, status: 400, error: "Enter the purchasing legal entity's name." };
  if (gstin && !/^[0-9]{2}[A-Z0-9]{13}$/.test(gstin)) return { ok: false as const, status: 400, error: "GSTIN should be 15 characters." };
  const amt = orderAmountPaise(cfg);
  let orderId: string;
  if (cfg.mode === "mock") orderId = randomId("order_mock");
  else {
    const res = await (d.fetchImpl ?? fetch)("https://api.razorpay.com/v1/orders", {
      method: "POST", headers: { Authorization: auth(cfg), "Content-Type": "application/json" },
      body: JSON.stringify({ amount: amt.total, currency: "INR", receipt: randomId("rcpt").slice(0, 40), notes: { product: "fdl-developer-edition" } }),
    });
    if (!res.ok) return { ok: false as const, status: 502, error: "Payment provider unavailable. Please try again." };
    const j = (await res.json()) as { id?: string; amount?: number; currency?: string };
    if (!j.id || j.amount !== amt.total || j.currency !== "INR") return { ok: false as const, status: 502, error: "Unexpected response from payment provider." };
    orderId = j.id;
  }
  const order: Order = { orderId, email, entity, gstin, amountPaise: amt.total, currency: "INR", status: "created", paymentId: null, createdAt: new Date(d.now?.() ?? Date.now()).toISOString(), paidAt: null, refundedAt: null, mode: cfg.mode };
  store.update((x) => { x.orders[orderId] = order; });
  return { ok: true as const, orderId, amount: amt.total, base: amt.base, gst: amt.gst, currency: "INR", keyId: cfg.mode === "mock" ? null : cfg.keyId, mode: cfg.mode };
}

async function confirmWithProvider(d: Deps, orderId: string, paymentId: string, expected: number): Promise<string | null> {
  if (d.cfg.mode === "mock") return null;
  const res = await (d.fetchImpl ?? fetch)(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, { headers: { Authorization: auth(d.cfg) } });
  if (!res.ok) return "Could not confirm the payment with the provider.";
  const p = (await res.json()) as { order_id?: string; amount?: number; currency?: string; status?: string };
  if (p.order_id !== orderId) return "Payment does not belong to this order.";
  if (p.amount !== expected || p.currency !== "INR") return "Payment amount does not match the order.";
  if (p.status !== "captured") return "Payment is not captured yet. You'll receive an email once it completes.";
  return null;
}

function markPaid(d: Deps, orderId: string, paymentId: string): Order | null {
  return d.store.update((x) => {
    const o = x.orders[orderId];
    if (!o) return null;
    if (o.status === "paid") return o; // idempotent
    if (o.status === "refunded") return o;
    o.status = "paid"; o.paymentId = paymentId; o.paidAt = new Date(d.now?.() ?? Date.now()).toISOString();
    return o;
  });
}

export function downloadLink(d: Deps, orderId: string): string {
  const exp = Math.floor((d.now?.() ?? Date.now()) / 1000) + d.cfg.downloadTtlSeconds;
  return `${d.cfg.siteUrl}/api/download?token=${encodeURIComponent(signToken({ purpose: "download", orderId, exp }, d.cfg.signingSecret))}`;
}

async function receipt(d: Deps, o: Order) {
  await sendEmail(d.cfg, { to: o.email, subject: "Your Financial Decision Lab developer licence", text: `Thank you. Order ${o.orderId}, ₹${(o.amountPaise / 100).toLocaleString("en-IN")} received for ${o.entity}.\n\nDownload (expires in ${Math.round(d.cfg.downloadTtlSeconds / 3600)} hours): ${downloadLink(d, o.orderId)}\n\nYou can request a fresh link any time at ${d.cfg.siteUrl}/account.\n\nThis is a receipt, not a GST tax invoice. Invoice format is subject to owner confirmation.` });
}

export async function verifyCheckout(d: Deps, input: { orderId?: unknown; paymentId?: unknown; signature?: unknown }) {
  const orderId = String(input.orderId ?? ""), paymentId = String(input.paymentId ?? ""), signature = String(input.signature ?? "");
  const o = d.store.getOrder(orderId);
  if (!o) return { ok: false as const, status: 404, error: "Order not found." };
  const secret = d.cfg.mode === "mock" ? d.cfg.signingSecret : d.cfg.keySecret!;
  if (!verifyPaymentSignature(orderId, paymentId, signature, secret)) return { ok: false as const, status: 400, error: "Payment signature is invalid." };
  const problem = await confirmWithProvider(d, orderId, paymentId, o.amountPaise);
  if (problem) return { ok: false as const, status: 402, error: problem };
  const was = o.status;
  const paid = markPaid(d, orderId, paymentId)!;
  if (paid.status === "refunded") return { ok: false as const, status: 410, error: "This order was refunded." };
  if (was !== "paid") await receipt(d, paid);
  return { ok: true as const, downloadUrl: downloadLink(d, orderId) };
}

/** Development-only: simulate the provider by producing the signature Razorpay would send. */
export function mockPay(d: Deps, orderId: string) {
  if (d.cfg.mode !== "mock") return null;
  const paymentId = randomId("pay_mock");
  return { orderId, paymentId, signature: hmacHex(d.cfg.signingSecret, `${orderId}|${paymentId}`) };
}

export async function handleWebhook(d: Deps, rawBody: string, signature: string | null, eventIdHeader: string | null) {
  if (d.cfg.mode === "disabled" || d.cfg.mode === "mock") return { status: 404, body: "not enabled" };
  if (!verifyWebhookSignature(rawBody, signature, d.cfg.webhookSecret!)) return { status: 400, body: "invalid signature" };
  let evt: any;
  try { evt = JSON.parse(rawBody); } catch { return { status: 400, body: "invalid json" }; }
  const eventId = eventIdHeader || `${evt?.event}:${evt?.payload?.payment?.entity?.id ?? evt?.payload?.refund?.entity?.id ?? ""}`;
  const already = d.store.update((x) => { if (x.processedEvents[eventId]) return true; x.processedEvents[eventId] = new Date().toISOString(); return false; });
  if (already) return { status: 200, body: "duplicate ignored" };
  const pay = evt?.payload?.payment?.entity;
  if (evt.event === "payment.captured" || evt.event === "order.paid") {
    const orderId = pay?.order_id; const o = orderId ? d.store.getOrder(orderId) : null;
    if (!o) return { status: 200, body: "unknown order" };
    if (pay.amount !== o.amountPaise || pay.currency !== "INR" || pay.status !== "captured") return { status: 200, body: "mismatch ignored" };
    const was = o.status; const paid = markPaid(d, orderId, pay.id)!;
    if (was !== "paid" && paid.status === "paid") await receipt(d, paid);
    return { status: 200, body: "ok" };
  }
  if (evt.event === "payment.failed") {
    const o = pay?.order_id ? d.store.getOrder(pay.order_id) : null;
    if (o && o.status === "created") d.store.update((x) => { x.orders[o.orderId].status = "failed"; });
    return { status: 200, body: "ok" };
  }
  if (evt.event === "refund.processed" || evt.event === "payment.refunded") {
    const paymentId = evt?.payload?.refund?.entity?.payment_id ?? pay?.id;
    d.store.update((x) => { for (const o of Object.values(x.orders)) if (o.paymentId === paymentId) { o.status = "refunded"; o.refundedAt = new Date().toISOString(); } });
    return { status: 200, body: "ok" };
  }
  return { status: 200, body: "ignored" };
}

export function checkDownload(d: Deps, token: string): { ok: true; order: Order } | { ok: false; status: number; error: string } {
  const p = verifyToken<{ purpose: string; orderId: string; exp: number }>(token, d.cfg.signingSecret, "download", (d.now?.() ?? Date.now()) / 1000);
  if (!p) return { ok: false, status: 403, error: "This download link is invalid or has expired. Request a new one from the account page." };
  const o = d.store.getOrder(p.orderId);
  if (!o || o.status !== "paid") return { ok: false, status: 403, error: "No active licence for this link." };
  return { ok: true, order: o };
}

export async function requestRecovery(d: Deps, emailIn: unknown) {
  const email = typeof emailIn === "string" ? emailIn.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email)) return { ok: false as const, status: 400, error: "Enter a valid email address." };
  const paid = d.store.ordersByEmail(email).filter((o) => o.status === "paid");
  if (paid.length) {
    const exp = Math.floor((d.now?.() ?? Date.now()) / 1000) + 30 * 60;
    const t = signToken({ purpose: "recover", email, exp }, d.cfg.signingSecret);
    await sendEmail(d.cfg, { to: email, subject: "Your order links", text: `Open this link within 30 minutes to see your orders and download links: ${d.cfg.siteUrl}/account?token=${encodeURIComponent(t)}` });
  }
  // Same response whether or not the email has orders (no account enumeration).
  return { ok: true as const, message: "If that email has a licence, we've sent a link to it. It expires in 30 minutes." };
}

export function ordersForRecoveryToken(d: Deps, token: string) {
  const p = verifyToken<{ purpose: string; email: string; exp: number }>(token, d.cfg.signingSecret, "recover", (d.now?.() ?? Date.now()) / 1000);
  if (!p) return null;
  return d.store.ordersByEmail(p.email).filter((o) => o.status === "paid").map((o) => ({ orderId: o.orderId, entity: o.entity, paidAt: o.paidAt, amountPaise: o.amountPaise, downloadUrl: downloadLink(d, o.orderId) }));
}
