import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";

export const hmacHex = (secret: string, data: string | Buffer) => createHmac("sha256", secret).update(data).digest("hex");

export function safeEqualHex(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || !/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** Razorpay Checkout: signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  if (!orderId || !paymentId || !signature) return false;
  return safeEqualHex(hmacHex(keySecret, `${orderId}|${paymentId}`), signature);
}

/** Razorpay webhooks: X-Razorpay-Signature = HMAC_SHA256(raw request body, webhook secret). Must use the RAW body. */
export function verifyWebhookSignature(rawBody: string | Buffer, signature: string | null, webhookSecret: string): boolean {
  if (!signature) return false;
  return safeEqualHex(hmacHex(webhookSecret, rawBody), signature);
}

const b64u = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

/** Compact signed token: base64url(JSON payload) + "." + hex HMAC. Payload must include exp (unix seconds). */
export function signToken(payload: Record<string, unknown>, secret: string): string {
  const body = b64u(Buffer.from(JSON.stringify(payload)));
  return `${body}.${hmacHex(secret, body)}`;
}

export function verifyToken<T extends { exp: number; purpose: string }>(token: string, secret: string, purpose: string, now = Date.now() / 1000): T | null {
  if (typeof token !== "string" || token.length > 2048) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig || !safeEqualHex(hmacHex(secret, body), sig)) return null;
  try {
    const p = JSON.parse(fromB64u(body).toString("utf8")) as T;
    if (p.purpose !== purpose || typeof p.exp !== "number" || p.exp < now) return null;
    return p;
  } catch { return null; }
}

export const randomId = (prefix: string) => `${prefix}_${randomBytes(12).toString("hex")}`;
