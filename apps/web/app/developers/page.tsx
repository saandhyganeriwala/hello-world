import type { Metadata } from "next";
import Link from "next/link";
import { TOOLS } from "@fdl/ui/registry";
import DevPlayground from "@/components/DevPlayground";
import Snippets from "@/components/Snippets";
import { SITE, priceTotal } from "@/lib/site";
export const metadata: Metadata = { title: "Developer edition — embed all ten tools", description: "Self-hosted, themeable widgets and full source for ten India-first financial decision tools. One payment of ₹10,000. No runtime calls, no keys.", alternates: { canonical: "/developers" } };
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export default function Page() {
  return (
    <div className="wrap" style={{ paddingTop: 48, display: "grid", gap: 56 }}>
      <header style={{ display: "grid", gap: 16, maxWidth: "72ch" }}>
        <p className="eyebrow">Developer edition</p>
        <h1 className="h1" style={{ fontSize: "clamp(34px,5.4vw,64px)" }}>All ten tools, on your site, under your brand.</h1>
        <p className="lede">Self-hostable widgets and full TypeScript source. Theme them, embed them in plain HTML, React, Next.js or any CMS. They run entirely in your visitors' browsers — no calls to us, no keys, no kill switch.</p>
        <div className="btns"><a className="btn btn-primary" href="#buy">Buy for {inr(SITE.priceINR)}{SITE.gstMode === "extra" ? " + GST" : ""}</a><a className="btn" href="#try">Try the sandbox</a><Link className="btn" href="/developers/docs">Read the docs</Link></div>
      </header>

      <section id="try" style={{ display: "grid", gap: 16 }} aria-labelledby="try-h">
        <h2 id="try-h" className="h2">Try every tool before you buy</h2>
        <DevPlayground />
      </section>

      <section style={{ display: "grid", gap: 16 }} aria-labelledby="snip-h">
        <h2 id="snip-h" className="h2">Drop-in snippets</h2>
        <Snippets />
      </section>

      <section style={{ display: "grid", gap: 16 }} aria-labelledby="inc-h">
        <h2 id="inc-h" className="h2">What's included</h2>
        <div className="three">
          <div><h3 className="h3">Included</h3><p>Ten tools as one bundle and ten individual packages · no-build IIFE and ESM builds · React component · custom element with Shadow DOM · self-hostable iframe wrapper · TypeScript source of the engine, tax rules and UI · tests and fixtures · working demos · integration docs · third-party notices, checksums and version manifest · 12 months of updates.</p></div>
          <div><h3 className="h3">Not included</h3><p>Financial advice · an external rates or market data feed · hosting by us (none is required) · automatic tax-rule updates for self-hosted copies (you deploy new releases yourself) · removal of required disclosures.</p></div>
          <div><h3 className="h3">Technical</h3><p>Zero runtime dependencies on our servers or any AI service. Works offline once loaded. Multiple widgets per page with isolated state. Light/dark/custom themes through CSS variables. Compact or full layouts. Branding off by default.</p></div>
        </div>
        <div className="tablewrap"><table className="table">
          <caption className="sr-only">Tools in the bundle</caption>
          <thead><tr><th scope="col">#</th><th scope="col">Tool</th><th scope="col">toolId</th></tr></thead>
          <tbody>{TOOLS.map((t) => <tr key={t.id}><td>{t.n}</td><td>{t.short}</td><td><code>{t.id}</code></td></tr>)}</tbody>
        </table></div>
      </section>

      <section id="buy" className="pricebox" aria-labelledby="buy-h">
        <h2 id="buy-h" className="h2">One payment, the whole bundle</h2>
        <div><span className="price">{inr(SITE.priceINR)}</span> <span className="muted">{SITE.gstMode === "extra" ? `+ 18% GST = ${inr(priceTotal())} total` : "including GST"}</span></div>
        <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
          <li>One purchasing legal entity; unlimited websites it owns and client deployments it is contracted for.</li>
          <li>No standalone resale or redistribution of the widget source, and no competing widget marketplace.</li>
          <li>Includes the released version and 12 months of updates. No forced attribution.</li>
        </ul>
        <p className="notice">Proposed terms. The final licence, taxes, invoice format, refund policy and update entitlement must be approved by the owner before launch. Payments run in sandbox mode until merchant onboarding and verification are complete.</p>
        <div className="btns"><Link className="btn btn-primary" href="/checkout">Continue to checkout</Link><Link className="btn" href="/license">Read the licence</Link></div>
      </section>
    </div>
  );
}
