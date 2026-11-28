import Link from "next/link";
import HeroDemo from "@/components/HeroDemo";
import Catalog from "@/components/Catalog";

export default function Home() {
  return (
    <div className="wrap">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Ten decision tools for Indian households</p>
          <h1 className="h1">Make better financial decisions, not just calculations.</h1>
          <p className="lede">Explore the trade-offs, risks and outcomes behind life's biggest money decisions. Free. Private. No sign-up.</p>
          <div className="btns">
            <Link className="btn btn-primary" href="/tools">Explore tools</Link>
            <Link className="btn" href="/developers">Embed these tools</Link>
          </div>
          <p className="muted" style={{ fontSize: 14, margin: 0 }}>Everything runs in your browser. Nothing you type is sent anywhere.</p>
        </div>
        <HeroDemo />
      </section>

      <section className="band" aria-labelledby="tools-h">
        <div className="band-head">
          <h2 id="tools-h" className="h2">Choose a decision</h2>
          <Link href="/tools" className="muted">All tools →</Link>
        </div>
        <Catalog />
      </section>

      <section className="band" aria-labelledby="how-h">
        <h2 id="how-h" className="h2">How these tools are different</h2>
        <div className="three">
          <div><h3 className="h3">Options, not a score</h3><p>Each tool compares real alternatives under the same budget and horizon, and says what would change the answer.</p></div>
          <div><h3 className="h3">Cash safety, separately</h3><p>A path can win on paper and still run out of money in a bad year. Wealth and liquidity are always shown side by side.</p></div>
          <div><h3 className="h3">Assumptions in the open</h3><p>Every number you didn't enter is labelled, editable and sourced. Tax rules carry their version and review status.</p></div>
          <div><h3 className="h3">Private by design</h3><p>No login, no tracking of your inputs, no data leaves your device. Export only if you choose to.</p></div>
        </div>
        <p><Link href="/how-it-works">How it works</Link> · <Link href="/methodology">Methodology & sources</Link> · <Link href="/privacy">Privacy</Link></p>
      </section>

      <section className="band" aria-labelledby="dev-h">
        <div className="band-head"><h2 id="dev-h" className="h2">Run these tools on your own site</h2></div>
        <p className="lede">All ten tools as self-hosted widgets and source code for publishers, fintechs, planners and lenders. One payment, no runtime calls to us.</p>
        <div className="btns"><Link className="btn" href="/developers">See the developer edition</Link></div>
      </section>
    </div>
  );
}
