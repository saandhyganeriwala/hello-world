"use client";
import React, { useEffect, useState } from "react";
type O = { orderId: string; entity: string; paidAt: string; amountPaise: number; downloadUrl: string };
export default function AccountClient() {
  const [email, setEmail] = useState(""); const [msg, setMsg] = useState<string | null>(null); const [orders, setOrders] = useState<O[] | null>(null);
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("token");
    if (!t) return;
    history.replaceState(null, "", "/account"); // keep the token out of history and referrers
    fetch("/api/account/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: t }) }).then(async (r) => { const j = await r.json(); if (r.ok) setOrders(j.orders); else setMsg(j.error); });
  }, []);
  if (orders) return orders.length ? (
    <table className="table"><thead><tr><th>Order</th><th>Entity</th><th>Paid</th><th></th></tr></thead><tbody>{orders.map((o) => <tr key={o.orderId}><td><code>{o.orderId}</code></td><td>{o.entity}</td><td>{o.paidAt?.slice(0, 10)}</td><td><a className="btn" href={o.downloadUrl}>Download</a></td></tr>)}</tbody></table>
  ) : <p>No active licences for this email.</p>;
  return (
    <form className="formgrid" onSubmit={async (e) => { e.preventDefault(); const r = await fetch("/api/account/recover", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }); const j = await r.json(); setMsg(j.message || j.error); }}>
      <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
      <button className="btn btn-primary" type="submit">Send me a link</button>
      {msg ? <p role="status" className="notice">{msg}</p> : null}
    </form>
  );
}
