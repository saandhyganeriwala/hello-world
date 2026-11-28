import fs from "node:fs";
import path from "node:path";
import { checkDownload, defaultDeps } from "@/lib/commerce/service";
import { rateLimit, clientKey } from "@/lib/commerce/ratelimit";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (!rateLimit(`dl:${clientKey(req)}`, 30, 60_000)) return new Response("Too many requests", { status: 429 });
  const d = defaultDeps();
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const r = checkDownload(d, token);
  if (!r.ok) return new Response(r.error, { status: r.status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const file = path.resolve(process.cwd(), d.cfg.releaseZip);
  if (!fs.existsSync(file)) return new Response("The release package has not been built on this server yet (run pnpm release:zip).", { status: 503 });
  const stat = fs.statSync(file);
  const stream = fs.createReadStream(file);
  return new Response(stream as unknown as ReadableStream, { headers: {
    "Content-Type": "application/zip", "Content-Length": String(stat.size), "Cache-Control": "no-store, private",
    "Content-Disposition": 'attachment; filename="financial-decision-lab-developer-edition.zip"', "X-Content-Type-Options": "nosniff",
  } });
}
