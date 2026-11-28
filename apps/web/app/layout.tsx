import "./site.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} — Make better financial decisions, not just calculations`, template: `%s · ${SITE.name}` },
  description: "Free, private decision tools for Indian households: buy vs rent, down payment, prepay vs invest, tax regime with a home loan, emergency fund, goals and more. No sign-up. Nothing leaves your device.",
  openGraph: { type: "website", siteName: SITE.name, locale: "en_IN" },
  robots: { index: true, follow: true },
  referrer: "no-referrer",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#121212" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <header className="hdr">
          <div className="wrap">
            <Link href="/" className="brand" aria-label={`${SITE.name} home`}><span className="brand-mark" aria-hidden="true">₹</span>{SITE.name}</Link>
            <nav className="nav" aria-label="Main">
              <Link href="/tools">Tools</Link>
              <Link href="/how-it-works">How it works</Link>
              <Link href="/methodology">Methodology</Link>
              <Link href="/developers">Developers</Link>
            </nav>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="ftr">
          <div className="wrap">
            <div className="cols">
              <div><h2>Tools</h2><ul><li><Link href="/tools">All ten tools</Link></li><li><Link href="/tools/buy-rent-or-wait">Buy, rent or wait?</Link></li><li><Link href="/tools/prepay-or-invest">Prepay or invest?</Link></li><li><Link href="/tools/tax-regime-home-loan">Tax regime with a home loan</Link></li></ul></div>
              <div><h2>Trust</h2><ul><li><Link href="/privacy">Privacy</Link></li><li><Link href="/methodology">Methodology & sources</Link></li><li><Link href="/how-it-works">How it works</Link></li></ul></div>
              <div><h2>Developers</h2><ul><li><Link href="/developers">Embed these tools</Link></li><li><Link href="/developers/docs">Integration docs</Link></li><li><Link href="/license">License terms</Link></li><li><Link href="/account">Order recovery</Link></li></ul></div>
              <div><h2>Legal</h2><ul><li><Link href="/terms">Terms</Link></li><li><Link href="/license">Developer license</Link></li></ul></div>
            </div>
            <p className="fine">These tools provide illustrative scenario comparisons under the assumptions shown. They are not financial, tax, legal or investment advice, do not recommend any security or product, and do not guarantee returns, tax savings or loan approval. Everything you enter is processed in your browser and never sent to us.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
