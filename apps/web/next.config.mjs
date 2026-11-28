/** @type {import('next').NextConfig} */
const baseCsp = [
  "default-src 'self'",
  // Next.js App Router injects inline bootstrap scripts; nonce-based CSP would force dynamic rendering of every page.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",       // financial inputs can never be posted to a third party from these pages
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];
const securityHeaders = (frameAncestors) => [
  { key: "Content-Security-Policy", value: [...baseCsp, `frame-ancestors ${frameAncestors}`].join("; ") },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];
const checkoutCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://*.razorpay.com",
  "connect-src 'self' https://*.razorpay.com",
  "frame-src https://api.razorpay.com https://checkout.razorpay.com",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@fdl/ui", "@fdl/finance-engine", "@fdl/tax-rules"],
  async headers() {
    return [
      { source: "/((?!embed|checkout).*)", headers: securityHeaders("'none'") },
      { source: "/embed/:path*", headers: securityHeaders("*") },
      { source: "/checkout/:path*", headers: [{ key: "Content-Security-Policy", value: checkoutCsp }, { key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/checkout", headers: [{ key: "Content-Security-Policy", value: checkoutCsp }, { key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};
export default nextConfig;
