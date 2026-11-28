/**
 * Commerce configuration — server-only. Secrets come from environment variables, never from the browser.
 * Modes:
 *   disabled       — checkout hidden (default when nothing is configured)
 *   mock           — local development: fake orders, server-side simulated payment, console "emails"
 *   razorpay-test  — Razorpay test keys (rzp_test_…); real API, no real money
 *   razorpay-live  — refused unless COMMERCE_LIVE_APPROVED=true (merchant onboarding + legal/tax sign-off)
 */
export type CommerceMode = "disabled" | "mock" | "razorpay-test" | "razorpay-live";

export interface CommerceConfig {
  mode: CommerceMode;
  priceBasePaise: number;      // ₹10,000 = 10,00,000 paise
  gstMode: "extra" | "included";
  gstRate: number;
  currency: "INR";
  keyId: string | null;
  keySecret: string | null;
  webhookSecret: string | null;
  signingSecret: string;
  dataDir: string;
  releaseZip: string;
  siteUrl: string;
  downloadTtlSeconds: number;
  liveApproved: boolean;
  problems: string[];
}

export function loadConfig(env: Record<string, string | undefined> = process.env): CommerceConfig {
  const problems: string[] = [];
  let mode = (env.COMMERCE_MODE as CommerceMode) || "disabled";
  const keyId = env.RAZORPAY_KEY_ID || null, keySecret = env.RAZORPAY_KEY_SECRET || null, webhookSecret = env.RAZORPAY_WEBHOOK_SECRET || null;
  const liveApproved = env.COMMERCE_LIVE_APPROVED === "true";
  if (mode === "razorpay-test" && (!keyId?.startsWith("rzp_test_") || !keySecret || !webhookSecret)) { problems.push("razorpay-test needs RAZORPAY_KEY_ID (rzp_test_…), RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET."); mode = "disabled"; }
  if (mode === "razorpay-live") {
    if (!liveApproved) { problems.push("Live payments are blocked until COMMERCE_LIVE_APPROVED=true (merchant approval, legal/tax review, owner-approved terms)."); mode = "disabled"; }
    else if (!keyId?.startsWith("rzp_live_") || !keySecret || !webhookSecret) { problems.push("razorpay-live needs live keys and a webhook secret."); mode = "disabled"; }
  }
  const signingSecret = env.DOWNLOAD_SIGNING_SECRET || (mode === "mock" ? "dev-only-insecure-signing-secret" : "");
  if (mode !== "disabled" && mode !== "mock" && signingSecret.length < 32) { problems.push("DOWNLOAD_SIGNING_SECRET must be at least 32 characters."); mode = "disabled"; }
  return {
    mode, priceBasePaise: Number(env.PRODUCT_PRICE_PAISE || 10_00_000), gstMode: env.GST_MODE === "included" ? "included" : "extra", gstRate: Number(env.GST_RATE || 0.18), currency: "INR",
    keyId, keySecret, webhookSecret, signingSecret, dataDir: env.COMMERCE_DATA_DIR || ".data", releaseZip: env.RELEASE_ZIP_PATH || "../../release/financial-decision-lab-developer-edition.zip",
    siteUrl: (env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""), downloadTtlSeconds: Number(env.DOWNLOAD_TTL_SECONDS || 60 * 60 * 24), liveApproved, problems,
  };
}

/** Total charged, computed on the server only. GST shown separately when "extra". */
export function orderAmountPaise(c: Pick<CommerceConfig, "priceBasePaise" | "gstMode" | "gstRate">): { base: number; gst: number; total: number } {
  if (c.gstMode === "included") { const base = Math.round(c.priceBasePaise / (1 + c.gstRate)); return { base, gst: c.priceBasePaise - base, total: c.priceBasePaise }; }
  const gst = Math.round(c.priceBasePaise * c.gstRate);
  return { base: c.priceBasePaise, gst, total: c.priceBasePaise + gst };
}
