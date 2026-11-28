/** Configurable brand (spec: working name is a placeholder). Override via NEXT_PUBLIC_BRAND_NAME / NEXT_PUBLIC_SITE_URL. */
export const SITE = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || "Financial Decision Lab",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
  priceINR: 10_000,
  gstMode: (process.env.NEXT_PUBLIC_GST_MODE as "extra" | "included" | undefined) || "extra",
  gstRate: 0.18,
};
export const priceTotal = () => (SITE.gstMode === "extra" ? Math.round(SITE.priceINR * (1 + SITE.gstRate)) : SITE.priceINR);
