import type { Metadata } from "next";
import Link from "next/link";
import Prose from "@/components/Prose";
export const metadata: Metadata = { title: "How it works", description: "How the decision tools compare options, handle uncertainty and keep your data on your device.", alternates: { canonical: "/how-it-works" } };
export default function Page() {
  return (
    <Prose eyebrow="How it works" title="Decisions, not calculations" lede="Every tool follows the same pattern: a question, a few essentials, then an honest comparison of alternatives.">
      <h2>1. Start with the decision</h2>
      <p>Each tool opens with the question it answers and three to six essential inputs. A clearly labelled sample scenario lets you see value immediately; replace it with your numbers whenever you like. Empty fields mean "unknown" — we never invent your income or risk tolerance.</p>
      <h2>2. Compare options on equal terms</h2>
      <p>Options share the same starting money, monthly budget, horizon and assumptions. Results show a plain-language conditional summary, a side-by-side comparison, feasibility and downside risks, the key drivers and exact break-even thresholds, editable assumptions, an action checklist and related tools.</p>
      <h2>3. Look at risk separately from wealth</h2>
      <p>We report the lowest point of your accessible money and any month you'd be short of cash, alongside long-run wealth. Stress buttons apply realistic shocks — relocation, income loss, rate rises, market falls.</p>
      <h2>4. Uncertainty without false precision</h2>
      <p>Base results are deterministic. Where useful, an optional simulation replays 1,000 seeded paths shared by every option, reporting P10/P50/P90 and "X of N paths" — model outcomes, not forecasts or probabilities of real events.</p>
      <h2>5. Your data stays with you</h2>
      <p>Calculations run in your browser. Nothing is sent to a server, logged or tracked. You can export a scenario file, print a report or save it locally on your device — always by choice. See <Link href="/privacy">Privacy</Link>.</p>
      <h2>What these tools are not</h2>
      <p>They are not financial, tax, legal or investment advice, and never recommend specific securities, funds or products. Personalised advice may require a SEBI-registered investment adviser.</p>
    </Prose>
  );
}
