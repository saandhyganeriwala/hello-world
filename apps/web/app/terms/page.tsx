import type { Metadata } from "next";
import Prose from "@/components/Prose";
export const metadata: Metadata = { title: "Terms of use", description: "Terms for using the free decision tools.", alternates: { canonical: "/terms" } };
export default function Page() {
  return (
    <Prose eyebrow="Terms" title="Terms of use" lede="Draft — requires owner approval and qualified Indian legal review before launch.">
      <h2>Nature of the tools</h2>
      <p>The tools provide illustrative scenario comparisons based on assumptions you enter or accept. They are not financial, investment, tax, legal or credit advice; they do not recommend any security, fund or product, and they do not promise returns, tax savings, loan sanction or credit approval. Decisions remain yours. Consider consulting a SEBI-registered investment adviser or a qualified tax professional.</p>
      <h2>Accuracy</h2>
      <p>We work to make calculations correct and test them against independent references, but rules change and every situation differs. Tax rules are versioned and labelled with their review status; unsupported situations are flagged. No warranty is given that results are complete or suitable for your circumstances.</p>
      <h2>Acceptable use</h2>
      <p>You may use the public tools freely for personal purposes. Commercial embedding requires the developer licence.</p>
      <h2>Liability</h2>
      <p>To the extent permitted by law, the operator is not liable for decisions made using the tools. Governing law and jurisdiction to be specified by the owner.</p>
    </Prose>
  );
}
