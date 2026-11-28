import type { ToolId } from "@fdl/finance-engine";

export type Category = "housing" | "life" | "tax";
export const CATEGORY_LABEL: Record<Category, string> = { housing: "Housing & property", life: "Money & life goals", tax: "Tax" };

export interface ToolMeta {
  id: ToolId;
  n: number;
  slug: string;
  short: string;
  question: string;
  outcome: string;
  categories: Category[];
  visual: "timeline" | "frontier" | "waterfall" | "tree" | "bars" | "matrix" | "split" | "survival" | "cashmap" | "heatmap";
  keywords: string[];
  related: ToolId[];
}

export const TOOLS: ToolMeta[] = [
  { id: "buy-rent-wait", n: 1, slug: "buy-rent-or-wait", short: "Buy, rent or wait?", question: "How does buying today compare with renting, or delaying the purchase, if my life changes?", outcome: "Three life paths compared on wealth, cash safety and what could flip the answer.", categories: ["housing"], visual: "timeline", keywords: ["home", "rent", "buy", "relocation", "job loss"], related: ["down-payment", "mobility-premium", "prepay-or-invest"] },
  { id: "down-payment", n: 2, slug: "down-payment-optimizer", short: "How much down payment?", question: "What down-payment range preserves liquidity without taking on unnecessarily expensive debt?", outcome: "A feasible down-payment band, EMI vs reserve trade-off and exact LTV boundaries.", categories: ["housing"], visual: "frontier", keywords: ["down payment", "LTV", "EMI", "reserve"], related: ["buy-rent-wait", "emergency-fund", "prepay-or-invest"] },
  { id: "windfall", n: 3, slug: "windfall-planner", short: "I received a lump sum", question: "How can a windfall cover commitments, reduce risk and support multiple goals?", outcome: "A rupee waterfall from gross amount to allocation, with stress tests.", categories: ["life"], visual: "waterfall", keywords: ["bonus", "inheritance", "lump sum", "debt"], related: ["multi-goal", "emergency-fund", "prepay-or-invest"] },
  { id: "mobility-premium", n: 4, slug: "career-cost-of-owning", short: "Career cost of owning", question: "What is being able to move for a better job worth — and would owning really stop me?", outcome: "The mobility premium in today's rupees and the break-even salary jump.", categories: ["housing"], visual: "tree", keywords: ["career", "relocation", "job offer", "mobility"], related: ["buy-rent-wait", "property-vs-financial"] },
  { id: "multi-goal", n: 5, slug: "multi-goal-planner", short: "Can I afford all my goals?", question: "When my monthly surplus is limited, which goals can I fund, and which sacrifices matter least to me?", outcome: "Goals you can fund under each priority rule, and the smallest changes to fund the rest.", categories: ["life"], visual: "bars", keywords: ["goals", "retirement", "education", "SIP"], related: ["windfall", "emergency-fund", "family-support"] },
  { id: "tax-regime-home-loan", n: 6, slug: "tax-regime-home-loan", short: "Tax regime with a home loan", question: "Does my home loan actually reduce my tax, and which regime gives lower total tax?", outcome: "A 2×2 comparison of old/new regimes with and without the loan, line by line.", categories: ["tax"], visual: "matrix", keywords: ["income tax", "old regime", "new regime", "home loan interest", "80C"], related: ["prepay-or-invest", "down-payment"] },
  { id: "prepay-or-invest", n: 7, slug: "prepay-or-invest", short: "Prepay or invest?", question: "Is reducing my existing loan or investing the money more attractive, given my liquidity and risk preferences?", outcome: "Wealth and cash-safety answers side by side, with the break-even return.", categories: ["housing"], visual: "split", keywords: ["prepayment", "home loan", "invest", "EMI"], related: ["tax-regime-home-loan", "emergency-fund", "down-payment"] },
  { id: "emergency-fund", n: 8, slug: "emergency-fund", short: "How big an emergency fund?", question: "What cash reserve balances financial safety against the cost of holding too much cash?", outcome: "Lean, balanced and high-resilience reserves, tested against your stress scenarios.", categories: ["life"], visual: "survival", keywords: ["emergency fund", "job loss", "liquidity", "insurance"], related: ["windfall", "multi-goal", "down-payment"] },
  { id: "family-support", n: 9, slug: "supporting-parents", short: "Supporting family", question: "How can I meet family support obligations without sacrificing essential household goals?", outcome: "Support timelines and living arrangements compared on your goals and cash.", categories: ["life", "housing"], visual: "cashmap", keywords: ["parents", "care", "family", "multigenerational"], related: ["multi-goal", "buy-rent-wait", "emergency-fund"] },
  { id: "property-vs-financial", n: 10, slug: "property-vs-financial-assets", short: "Property or financial assets?", question: "For a defined goal, should I invest in a rental property or in financial assets?", outcome: "Liquidatable after-tax wealth, cash burden and goal funding for each route.", categories: ["housing"], visual: "heatmap", keywords: ["rental property", "real estate", "investment", "yield"], related: ["buy-rent-wait", "mobility-premium", "multi-goal"] },
];

export const toolById = (id: string) => TOOLS.find((t) => t.id === id);
export const toolBySlug = (slug: string) => TOOLS.find((t) => t.slug === slug);
