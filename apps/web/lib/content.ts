import type { ToolId } from "@fdl/finance-engine";

export interface ToolContent {
  seoTitle: string;
  description: string;
  intro: string[];
  example: { title: string; body: string[] };
  assumptions: string[];
  limitations: string[];
  method: string[];
  sources: { label: string; url?: string }[];
  faqs: { q: string; a: string }[];
}

const COMMON_SOURCES = [
  { label: "Methodology and conventions for all tools", url: "/methodology" },
];

export const CONTENT: Partial<Record<ToolId, ToolContent>> = {
  "prepay-or-invest": {
    seoTitle: "Prepay home loan or invest? Break-even return calculator (India)",
    description: "Compare prepaying your home loan with investing the same money: net worth, liquidity, interest saved, break-even return, rate-reset and market stress. Free, private, no sign-up.",
    intro: [
      "Prepaying a loan gives a known saving: the interest you would otherwise pay at today's rate. Investing gives an uncertain return, but keeps the money accessible. This tool compares both, and the splits in between, using the same cash and the same monthly budget over the same horizon.",
      "It answers two questions separately, because they often have different answers: which option builds more wealth, and which keeps you safer if something goes wrong.",
    ],
    example: {
      title: "Worked example (illustrative)",
      body: [
        "Outstanding ₹50 lakh at 8.5% floating, 15 years left (EMI ₹49,237 when rounded up to the rupee). A ₹5 lakh lump sum is available on top of a ₹6 lakh emergency reserve. The illustrative investment return is 10% a year before a 0.5% fee and a 12.5% flat tax on gains at exit.",
        "Over 15 years, prepaying all ₹5 lakh and then investing the freed EMI ends slightly ahead of investing the lump sum, because the after-fee, after-tax investment return is close to the loan's 8.84% effective annual cost. The break-even gross return is shown in the results. Change any number and the comparison updates.",
      ],
    },
    assumptions: [
      "Same starting cash and same monthly budget (current EMI + any recurring amount) for every option.",
      "Loan interest: annual rate ÷ 12 on the opening monthly balance; EMI rounded up to the rupee; final payment capped.",
      "Investment return is an annual compound rate you choose; volatility is used only in the optional simulation.",
      "Gains are taxed at a flat illustrative rate when realised (or you can enter an after-tax return).",
      "Interest tax benefit, if any, uses your marginal rate and annual cap.",
      "The property's value is identical across options and excluded.",
    ],
    limitations: [
      "Lenders using daily interest or different reset dates will produce slightly different numbers.",
      "Future rate resets are not forecast; use the stress buttons to see their effect.",
      "Tax on investment gains is simplified to one flat rate.",
      "The optional simulation uses a log-normal return model; real markets can behave differently.",
    ],
    method: [
      "Each month: investments grow → loan interest accrues and the EMI is paid → prepayment and any charge are applied → the rest of the monthly budget is invested (or, if negative, withdrawn).",
      "If an option runs out of accessible money, the gap is recorded as an unfunded shortfall carried at your emergency-borrowing rate, and flagged.",
      "Prepayment charges are funded from the same allocation (prepaid principal = allocation ÷ (1 + charge)).",
      "Break-even return: the investment return at which investing everything and prepaying everything end with the same net worth, found by scanning −5% to 25% and refining every crossing.",
      "Simulation: 1,000 seeded paths shared by all options (common random numbers); P10/P50/P90 are model outcomes, not forecasts.",
    ],
    sources: [
      { label: "RBI (Pre-payment Charges on Loans) Directions, 2025 — floating-rate loans to individuals", url: "https://rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=12878" },
      { label: "RBI Master Directions — commercial banks (prepayment)", url: "https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13140" },
      ...COMMON_SOURCES,
    ],
    faqs: [
      { q: "Is prepaying a guaranteed 8.5% return?", a: "No. Prepaying saves the interest you would have paid at the loan's rate, which for a floating loan can change. It is a contractual interest reduction under the assumed rate path, not a guaranteed investment return." },
      { q: "Should I reduce EMI or tenure?", a: "Reducing tenure usually saves more interest; reducing EMI frees monthly cash. The tool models both. Your lender's default may differ — ask explicitly." },
      { q: "Does the tax deduction change the answer?", a: "Only if you actually claim it. Under the new regime there is no deduction for interest on a self-occupied home. Use the tax-regime tool for your exact figure." },
      { q: "What if I would spend the freed-up EMI?", a: "Choose 'I'd likely spend it'. That money is then shown as spent, not as wealth, which is the honest comparison." },
    ],
  },
};
