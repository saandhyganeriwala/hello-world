import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig, orderAmountPaise } from "../lib/commerce/config";
import { Store } from "../lib/commerce/store";
import { createOrder, verifyCheckout, handleWebhook, checkDownload, downloadLink, mockPay, requestRecovery, ordersForRecoveryToken, type Deps } from "../lib/commerce/service";
import { hmacHex, signToken, verifyToken, verifyPaymentSignature } from "../lib/commerce/crypto";

const SECRET = "x".repeat(40);
function deps(mode: "mock" | "razorpay-test", fetchImpl?: typeof fetch, now = () => Date.now()): Deps {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fdl-"));
  const cfg = loadConfig({ COMMERCE_MODE: mode, RAZORPAY_KEY_ID: "rzp_test_abc", RAZORPAY_KEY_SECRET: "keysecret", RAZORPAY_WEBHOOK_SECRET: "whsecret", DOWNLOAD_SIGNING_SECRET: SECRET, COMMERCE_DATA_DIR: dir });
  return { cfg, store: new Store(dir), fetchImpl, now };
}

describe("commerce config", () => {
  it("live mode is refused without explicit approval", () => {
    const c = loadConfig({ COMMERCE_MODE: "razorpay-live", RAZORPAY_KEY_ID: "rzp_live_x", RAZORPAY_KEY_SECRET: "s", RAZORPAY_WEBHOOK_SECRET: "w", DOWNLOAD_SIGNING_SECRET: SECRET });
    expect(c.mode).toBe("disabled");
    expect(c.problems.join(" ")).toMatch(/COMMERCE_LIVE_APPROVED/);
  });
  it("test mode refuses live keys", () => { expect(loadConfig({ COMMERCE_MODE: "razorpay-test", RAZORPAY_KEY_ID: "rzp_live_x", RAZORPAY_KEY_SECRET: "s", RAZORPAY_WEBHOOK_SECRET: "w", DOWNLOAD_SIGNING_SECRET: SECRET }).mode).toBe("disabled"); });
  it("price: ₹10,000 + 18% GST when extra; GST carved out when included", () => {
    expect(orderAmountPaise({ priceBasePaise: 10_00_000, gstMode: "extra", gstRate: 0.18 })).toEqual({ base: 10_00_000, gst: 1_80_000, total: 11_80_000 });
    const inc = orderAmountPaise({ priceBasePaise: 10_00_000, gstMode: "included", gstRate: 0.18 });
    expect(inc.total).toBe(10_00_000); expect(inc.base + inc.gst).toBe(10_00_000);
  });
});

describe("checkout (mock mode)", () => {
  it("ignores any browser-supplied amount; server sets it", async () => {
    const d = deps("mock");
    const r = await createOrder(d, { email: "buyer@example.com", entity: "Acme Pvt Ltd", ...( { amount: 1 } as any) });
    expect(r.ok && r.amount).toBe(11_80_000);
  });
  it("valid signature → paid, idempotent on replay, receipt sent once", async () => {
    const d = deps("mock");
    const o = await createOrder(d, { email: "Buyer@Example.com", entity: "Acme" });
    if (!o.ok) throw new Error();
    const p = mockPay(d, o.orderId)!;
    const a = await verifyCheckout(d, p), b = await verifyCheckout(d, p);
    expect(a.ok && b.ok).toBe(true);
    const outbox = fs.readFileSync(path.join(d.cfg.dataDir, "outbox.log"), "utf8").trim().split("\n");
    expect(outbox.length).toBe(1);
    expect(d.store.getOrder(o.orderId)!.email).toBe("buyer@example.com");
  });
  it("tampered signature or swapped payment id is rejected", async () => {
    const d = deps("mock");
    const o = await createOrder(d, { email: "a@b.co", entity: "X" });
    if (!o.ok) throw new Error();
    const p = mockPay(d, o.orderId)!;
    expect((await verifyCheckout(d, { ...p, signature: p.signature.replace(/.$/, (c) => (c === "a" ? "b" : "a")) })).ok).toBe(false);
    expect((await verifyCheckout(d, { ...p, paymentId: "pay_other" })).ok).toBe(false);
  });
  it("invalid email/entity rejected", async () => {
    const d = deps("mock");
    expect((await createOrder(d, { email: "nope", entity: "X" })).ok).toBe(false);
    expect((await createOrder(d, { email: "a@b.co", entity: "" })).ok).toBe(false);
  });
});

describe("razorpay-test mode with provider confirmation", () => {
  const mkFetch = (payment: Record<string, unknown>): typeof fetch => (async (url: any, init?: any) => {
    const u = String(url);
    if (u.endsWith("/v1/orders")) { const b = JSON.parse(init.body); return new Response(JSON.stringify({ id: "order_T1", amount: b.amount, currency: "INR" }), { status: 200 }); }
    if (u.includes("/v1/payments/")) return new Response(JSON.stringify(payment), { status: 200 });
    return new Response("{}", { status: 404 });
  }) as any;
  it("amount mismatch at provider is refused even with a valid signature", async () => {
    const d = deps("razorpay-test", mkFetch({ order_id: "order_T1", amount: 100, currency: "INR", status: "captured" }));
    await createOrder(d, { email: "a@b.co", entity: "X" });
    const sig = hmacHex("keysecret", "order_T1|pay_1");
    const r = await verifyCheckout(d, { orderId: "order_T1", paymentId: "pay_1", signature: sig });
    expect(r.ok).toBe(false);
  });
  it("authorised-but-not-captured payment is pending, not paid", async () => {
    const d = deps("razorpay-test", mkFetch({ order_id: "order_T1", amount: 11_80_000, currency: "INR", status: "authorized" }));
    await createOrder(d, { email: "a@b.co", entity: "X" });
    const r = await verifyCheckout(d, { orderId: "order_T1", paymentId: "pay_1", signature: hmacHex("keysecret", "order_T1|pay_1") });
    expect(r.ok).toBe(false);
    expect(d.store.getOrder("order_T1")!.status).toBe("created");
  });
  it("webhook: raw-body signature, duplicate events ignored, mismatched amount ignored, refund revokes", async () => {
    const d = deps("razorpay-test", mkFetch({}));
    await createOrder(d, { email: "a@b.co", entity: "X" });
    const body = (evt: string, amount = 11_80_000, extra: any = {}) => JSON.stringify({ event: evt, payload: { payment: { entity: { id: "pay_9", order_id: "order_T1", amount, currency: "INR", status: "captured" } }, ...extra } });
    const sig = (b: string) => hmacHex("whsecret", b);
    expect((await handleWebhook(d, body("payment.captured"), "bad", "e0")).status).toBe(400);
    const bad = body("payment.captured", 1);
    await handleWebhook(d, bad, sig(bad), "e1");
    expect(d.store.getOrder("order_T1")!.status).toBe("created");
    const good = body("payment.captured");
    expect((await handleWebhook(d, good, sig(good), "e2")).status).toBe(200);
    expect(d.store.getOrder("order_T1")!.status).toBe("paid");
    expect((await handleWebhook(d, good, sig(good), "e2")).body).toBe("duplicate ignored");
    const ref = JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { id: "rfnd_1", payment_id: "pay_9" } } } });
    await handleWebhook(d, ref, sig(ref), "e3");
    expect(d.store.getOrder("order_T1")!.status).toBe("refunded");
    const t = new URL(downloadLink(d, "order_T1")).searchParams.get("token")!;
    expect(checkDownload(d, t).ok).toBe(false);
  });
});

describe("download links and recovery", () => {
  it("expire, are tamper-proof and require a paid order", async () => {
    let now = Date.now();
    const d = deps("mock", undefined, () => now);
    const o = await createOrder(d, { email: "a@b.co", entity: "X" });
    if (!o.ok) throw new Error();
    const unpaid = new URL(downloadLink(d, o.orderId)).searchParams.get("token")!;
    expect(checkDownload(d, unpaid).ok).toBe(false);
    await verifyCheckout(d, mockPay(d, o.orderId)!);
    const t = new URL(downloadLink(d, o.orderId)).searchParams.get("token")!;
    expect(checkDownload(d, t).ok).toBe(true);
    expect(checkDownload(d, t.slice(0, -2) + "00").ok).toBe(false);
    now += (d.cfg.downloadTtlSeconds + 5) * 1000;
    expect(checkDownload(d, t).ok).toBe(false);
  });
  it("recovery: same answer for unknown emails; token lists only that email's paid orders", async () => {
    const d = deps("mock");
    const o = await createOrder(d, { email: "a@b.co", entity: "X" });
    if (!o.ok) throw new Error();
    await verifyCheckout(d, mockPay(d, o.orderId)!);
    const r1 = await requestRecovery(d, "a@b.co"), r2 = await requestRecovery(d, "nobody@b.co");
    expect(r1.ok && r2.ok && r1.message === r2.message).toBe(true);
    const tok = signToken({ purpose: "recover", email: "a@b.co", exp: Date.now() / 1000 + 60 }, SECRET);
    expect(ordersForRecoveryToken(d, tok)!.length).toBe(1);
    expect(ordersForRecoveryToken(d, signToken({ purpose: "download", email: "a@b.co", exp: Date.now() / 1000 + 60 }, SECRET))).toBeNull();
  });
  it("token purpose and signature checks", () => {
    const t = signToken({ purpose: "download", orderId: "o", exp: Date.now() / 1000 + 10 }, SECRET);
    expect(verifyToken(t, SECRET, "download")).not.toBeNull();
    expect(verifyToken(t, "y".repeat(40), "download")).toBeNull();
    expect(verifyPaymentSignature("o", "p", "zz", "k")).toBe(false);
  });
});
