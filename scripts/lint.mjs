#!/usr/bin/env node
/**
 * Project lint: architectural and privacy rules that generic linters don't know about.
 *  - engine and tax-rules must stay pure: no DOM, network, storage, timers other than the scheduler
 *  - UI must not call the network or log
 *  - localStorage only inside the opt-in useToolState hook
 *  - no secrets committed
 */
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const problems = [];
const walk = (d, out = []) => { for (const f of fs.readdirSync(d)) { if (["node_modules", ".next", "dist", ".gen", "release", ".data", ".data-e2e", "test-results"].includes(f)) continue; const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p, out) : out.push(p); } return out; };
const src = (dir) => walk(path.join(root, dir)).filter((f) => /\.(ts|tsx)$/.test(f));
for (const f of [...src("packages/finance-engine/src"), ...src("packages/tax-rules/src")]) {
  const t = fs.readFileSync(f, "utf8");
  for (const [re, msg] of [[/\b(window|document|localStorage|sessionStorage|navigator)\./, "DOM/storage access in pure engine"], [/\bfetch\(|XMLHttpRequest|WebSocket/, "network access in engine"], [/console\.log/, "console.log in engine"]]) if (re.test(t)) problems.push(`${path.relative(root, f)}: ${msg}`);
}
for (const f of src("packages/ui/src")) {
  const t = fs.readFileSync(f, "utf8");
  if (/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(t)) problems.push(`${path.relative(root, f)}: network call in UI (tools must never transmit inputs)`);
  if (/console\.log/.test(t)) problems.push(`${path.relative(root, f)}: console.log in UI`);
  if (/localStorage/.test(t) && !f.endsWith("useToolState.ts")) problems.push(`${path.relative(root, f)}: localStorage outside the opt-in hook`);
}
const secret = /(rzp_(live|test)_[A-Za-z0-9]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-ant-[A-Za-z0-9]{10,}|AKIA[0-9A-Z]{16})/;
for (const f of walk(root).filter((f) => /\.(ts|tsx|js|mjs|json|md|yaml|env|example)$/.test(f) && !f.includes("pnpm-lock"))) if (secret.test(fs.readFileSync(f, "utf8"))) problems.push(`${path.relative(root, f)}: possible secret`);
if (fs.existsSync(path.join(root, "apps/web/.env")) || fs.existsSync(path.join(root, ".env"))) problems.push(".env file present in the repository tree (must stay untracked)");
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log("lint: ok");
