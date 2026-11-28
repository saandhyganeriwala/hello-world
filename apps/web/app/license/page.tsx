import type { Metadata } from "next";
import Prose from "@/components/Prose";
export const metadata: Metadata = { title: "Developer licence (draft)", description: "Proposed commercial licence terms for the developer edition.", alternates: { canonical: "/license" } };
export default function Page() {
  return (
    <Prose eyebrow="Draft — owner approval required" title="Developer edition licence" lede="Proposed terms for discussion. Not in force until approved by the owner and reviewed by qualified Indian counsel.">
      <h2>1. Grant</h2><p>On full payment, the purchasing legal entity ("Licensee") receives a perpetual, non-exclusive, non-transferable licence to use, modify and deploy the software (widgets and source) on (a) unlimited websites and applications owned or operated by the Licensee, and (b) deployments for end clients for whom the Licensee is contracted to build or operate them.</p>
      <h2>2. Restrictions</h2><ul><li>No standalone resale, sublicensing or redistribution of the widget source code or packages, in original or modified form.</li><li>No use to build or populate a competing widget library, template marketplace or calculator-as-a-service offering.</li><li>Required regulatory notices, assumptions and limitations must remain visible; results must not be altered or fabricated.</li><li>Do not imply endorsement by the licensor; no forced attribution is required.</li></ul>
      <h2>3. Updates</h2><p>The price includes the released version and updates published within 12 months of purchase. Self-hosted copies do not update automatically; tax-rule and regulatory updates must be deployed by the Licensee. No obligation to provide lifetime regulatory updates.</p>
      <h2>4. No advice; compliance</h2><p>The software produces illustrative scenario comparisons. It is not financial, tax, legal or investment advice. The Licensee is responsible for its own regulatory compliance (including SEBI rules on investment advice) in how it presents and uses the tools; this licence does not authorise bypassing those requirements.</p>
      <h2>5. Warranty and liability</h2><p>Provided "as is" to the extent permitted by law; liability capped at the fee paid. Details to be finalised.</p>
      <h2>6. Third-party components</h2><p>Open-source components are licensed under their own terms, listed in THIRD_PARTY_NOTICES in the package.</p>
      <h2>7. Price, tax and refunds</h2><p>₹10,000 one-time; GST treatment, invoice format and refund policy to be confirmed by the owner and shown before payment.</p>
    </Prose>
  );
}
