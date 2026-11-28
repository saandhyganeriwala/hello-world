import type { Metadata } from "next";
import Prose from "@/components/Prose";
export const metadata: Metadata = { title: "Privacy", description: "Your financial inputs never leave your device.", alternates: { canonical: "/privacy" } };
export default function Page() {
  return (
    <Prose eyebrow="Privacy" title="Your numbers stay on your device" lede="Draft privacy notice — to be finalised with legal review before launch.">
      <h2>Using the tools</h2>
      <ul>
        <li>No account, email, phone number, PAN, bank linking or document upload is ever requested.</li>
        <li>All calculations run in your browser. Inputs are not transmitted, stored, logged, or included in URLs, analytics, error reports or session replay.</li>
        <li>By default inputs live only in memory and disappear when you close the page. You may opt in to "Remember my inputs on this device", which stores them in your browser's local storage only; untick it to delete them. Avoid this on shared devices.</li>
        <li>Exports (scenario file, print/PDF, copied summary) happen only when you ask and never pass through our servers.</li>
        <li>Pages are served with a strict content-security policy that blocks sending data to third parties, and with <code>Referrer-Policy: no-referrer</code>.</li>
        <li>If page-view analytics are enabled by the operator, they record only coarse page views — never financial attributes.</li>
      </ul>
      <h2>Buying the developer edition</h2>
      <p>Only buyers identify themselves. We store the purchaser's email, order and payment references and the licence entitlement — never any tool inputs. Card details are handled by the payment provider and never reach us. Order records are retained as required for tax and accounting; contact us to access or correct them.</p>
      <h2>Contact</h2>
      <p>Operator contact details to be added before launch.</p>
    </Prose>
  );
}
