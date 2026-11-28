import { loadConfig, orderAmountPaise } from "@/lib/commerce/config";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  const c = loadConfig();
  const a = orderAmountPaise(c);
  return Response.json({ mode: c.mode, base: a.base, gst: a.gst, total: a.total, gstMode: c.gstMode, problems: c.mode === "disabled" ? c.problems : [] }, { headers: { "Cache-Control": "no-store" } });
}
