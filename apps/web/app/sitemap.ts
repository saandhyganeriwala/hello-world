import type { MetadataRoute } from "next";
import { TOOLS } from "@fdl/ui/registry";
import { SITE } from "@/lib/site";
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date("2026-11-28");
  return ["", "/tools", "/how-it-works", "/methodology", "/privacy", "/terms", "/developers", "/developers/docs", "/license", ...TOOLS.map((t) => `/tools/${t.slug}`)].map((p) => ({ url: `${SITE.url}${p}`, lastModified: now, changeFrequency: "monthly", priority: p === "" ? 1 : p.startsWith("/tools/") ? 0.8 : 0.5 }));
}
