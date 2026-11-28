import { ordersForRecoveryToken, defaultDeps } from "@/lib/commerce/service";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const { token } = await req.json().catch(() => ({}));
  const orders = ordersForRecoveryToken(defaultDeps(), String(token ?? ""));
  if (!orders) return Response.json({ error: "This link is invalid or has expired." }, { status: 403 });
  return Response.json({ orders }, { headers: { "Cache-Control": "no-store" } });
}
