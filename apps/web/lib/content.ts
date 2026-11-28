import type { ToolId } from "@fdl/finance-engine";
import { MORE } from "./content-more";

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

const BASE: Partial<Record<ToolId, ToolContent>> = {
  "buy-rent-wait": {
    seoTitle: "Buy, rent or wait? Life-path home buying simulator (India)",
    description: "Compare buying a home now, renting, or buying later — with relocation, job loss, child costs, RBI LTV limits, stamp duty, selling costs and capital gains. Free and private.",
    intro: [
      "Most rent-vs-buy calculators compare one smooth path. Real lives aren't smooth: people relocate, lose income for a while, support family or need a bigger home. This simulator runs three paths — buy now, keep renting, or rent and then buy — through the same life events, with the same savings, income and horizon.",
      "It reports wealth on a liquidation basis (as if you sold everything, after costs and taxes) and, separately, the lowest point of your accessible money, because a path can win on paper and still run out of cash in a bad year.",
    ],
    example: { title: "Worked example (illustrative)", body: [
      "A ₹1 crore home, comparable rent ₹30,000, ₹30 lakh of liquid savings, ₹1.8 lakh monthly take-home, ₹70,000 of other essential spending, loan at 8.5% for 20 years, and a relocation in year 4.",
      "For a loan above ₹75 lakh, RBI's ceiling of 75% of the lender-eligible value means a ₹25 lakh minimum down payment. Add 6% stamp duty, 1% registration, 1% brokerage, furnishing and moving, and about ₹35.5 lakh is needed upfront — more than the ₹30 lakh available. The tool says so plainly, shows the gap and the price your savings can support, and compares renting with buying later instead.",
    ] },
    assumptions: [
      "Equal starting savings, income and non-housing spending across paths; housing is the only difference.",
      "Maximum loan follows RBI LTV bands on the lender-eligible value (stamp duty and registration are paid in cash), or your lender's lower cap.",
      "Rent rises once a year from the lease start; ownership costs rise with inflation.",
      "Surplus cash first refills your chosen cash reserve, then is invested; deficits draw cash, then investments, then are recorded as unfunded.",
      "Selling costs and capital-gains tax are deducted whenever a home is sold, and in the liquidation-basis net worth.",
    ],
    limitations: [
      "House-price growth, rent growth and returns are your assumptions — no market data feed is used.",
      "Capital-gains reinvestment exemptions and indexation choices are not modelled; a flat rate is used.",
      "Rental income from letting out uses a simplified tax treatment.",
      "Lenders also assess income (FOIR) and credit history; feasibility here covers LTV and cash only.",
    ],
    method: [
      "Monthly ledger: growth → income and spending (incl. events) → housing costs → relocation/sale/purchase → surplus or deficit.",
      "Rent-then-buy purchases at the then-current price; if cash or financing falls short, it is reported as a financing failure and the path keeps renting.",
      "Break-even stay: the first month after which buying's liquidation net worth stays at or above renting's, without events.",
      "What-could-flip: for each driver, the value that equalises outcomes at the horizon, found by scanning a range and refining every crossing.",
      "Simulation: 1,000 seeded paths with correlated investment and house-price shocks and Bernoulli life events, shared by all three paths.",
    ],
    sources: [
      { label: "RBI housing-finance LTV directions (verify lender applicability)", url: "https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12939" },
      { label: "Methodology and conventions", url: "/methodology" },
    ],
    faqs: [
      { q: "Why does the tool say I can't buy?", a: "Because the lender can finance only a share of the eligible property value, and stamp duty, registration, brokerage and furnishing must be paid in cash. If your savings don't cover both, buying now isn't feasible — the tool shows by how much." },
      { q: "Is buying always better in the long run?", a: "No. It depends on the price-to-rent ratio, rent and price growth, investment returns, transaction costs and how long you stay. The 'What could flip this?' section shows the thresholds." },
      { q: "Does it count the value of stability?", a: "Only if you enter it, and only separately. Non-financial value is never mixed into the wealth figures." },
      { q: "What happens if I have to move soon after buying?", a: "Add a relocation event and choose sell, rent out, or return. The tool includes overlapping EMI and rent, sale delays, discounts, selling costs and tax." },
    ],
  },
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

export const CONTENT: Partial<Record<ToolId, ToolContent>> = { ...BASE, ...MORE };
