"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";

type Cfg = { mode: string; base: number; gst: number; total: number; gstMode: string; problems: string[] };
declare global { interface Window { Razorpay?: any } }
const inr = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export default function CheckoutForm() {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [email, setEmail] = useState(""); const [entity, setEntity] = useState(""); const [gstin, setGstin] = useState(""); const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [done, setDone] = useState<string | null>(null);
  useEffect(() => { fetch("/api/checkout/config").then((r) => r.json()).then(setCfg).catch(() => setCfg(null)); }, []);
  const verify = async (payload: Record<string, string>) => {
    const v = await fetch("/api/checkout/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const j = await v.json();
    if (!v.ok) throw new Error(j.error || "Verification failed.");
    setDone(j.downloadUrl);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null); setBusy(true);
    try {
      const r = await fetch("/api/checkout/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, entity, gstin }) });
      const o = await r.json();
      if (!r.ok) throw new Error(o.error);
      if (o.mode === "mock") {
        const p = await (await fetch("/api/checkout/mock-pay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: o.orderId }) })).json();
        await verify(p);
      } else {
        await new Promise<void>((res, rej) => { if (window.Razorpay) return res(); const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.onload = () => res(); s.onerror = () => rej(new Error("Could not load the payment window.")); document.body.appendChild(s); });
        const rz = new window.Razorpay({ key: o.keyId, order_id: o.orderId, amount: o.amount, currency: "INR", name: "Financial Decision Lab", description: "Developer edition licence", prefill: { email },
          handler: (resp: Record<string, string>) => verify(resp).catch((err) => setMsg(err.message)), modal: { ondismiss: () => setBusy(false) } });
        rz.on("payment.failed", () => setMsg("Payment failed. You have not been charged; please try again."));
        rz.open();
        return;
      }
    } catch (err: any) { setMsg(err.message || "Something went wrong."); }
    setBusy(false);
  };
  if (!cfg) return <p className="muted">Loading checkout…</p>;
  if (done) return (
    <div className="notice" role="status"><p style={{ margin: 0 }}><strong>Payment confirmed.</strong> A receipt with your download link has been {cfg.mode === "mock" ? "written to the local outbox (mock mode — no real email is sent)" : "emailed to you"}.</p><p><a className="btn btn-primary" href={done}>Download the developer edition</a></p><p className="muted" style={{ fontSize: 13 }}>The link expires. Get a fresh one any time from <Link href="/account">order recovery</Link>.</p></div>
  );
  return (
    <form className="formgrid" onSubmit={submit} noValidate>
      {cfg.mode === "disabled" ? <p className="notice" role="status">Checkout is not enabled on this deployment. {cfg.problems.join(" ")}</p> : null}
      {cfg.mode === "mock" ? <p className="notice">Development mock mode: no money moves and no email is sent.</p> : null}
      {cfg.mode === "razorpay-test" ? <p className="notice">Razorpay test mode: use test cards only. No real payment is taken.</p> : null}
      <label>Work email<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Purchasing legal entity<input required autoComplete="organization" value={entity} onChange={(e) => setEntity(e.target.value)} /></label>
      <label>GSTIN (optional)<input value={gstin} onChange={(e) => setGstin(e.target.value)} maxLength={15} /></label>
      <table className="table" aria-label="Price breakdown"><tbody>
        <tr><th scope="row">Developer edition (10 tools)</th><td style={{ textAlign: "right" }}>{inr(cfg.base)}</td></tr>
        <tr><th scope="row">GST 18% {cfg.gstMode === "included" ? "(included)" : ""}</th><td style={{ textAlign: "right" }}>{inr(cfg.gst)}</td></tr>
        <tr><th scope="row">Total payable</th><td style={{ textAlign: "right", fontWeight: 700 }}>{inr(cfg.total)}</td></tr>
      </tbody></table>
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontWeight: 400 }}><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ minHeight: 0, width: 18, height: 18, marginTop: 3 }} /> <span>I agree to the <Link href="/license">licence terms</Link> and <Link href="/terms">terms of use</Link>. Refund policy: to be confirmed by the owner before launch.</span></label>
      {msg ? <p role="alert" className="notice">{msg}</p> : null}
      <button className="btn btn-primary" type="submit" disabled={busy || !agree || cfg.mode === "disabled"}>{busy ? "Processing…" : `Pay ${inr(cfg.total)}`}</button>
    </form>
  );
}
