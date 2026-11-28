import fs from "node:fs";
import path from "node:path";
import type { CommerceConfig } from "./config";

/**
 * Email transport. In mock/test modes messages are written to <dataDir>/outbox.log for local verification.
 * Production email requires configuring a provider (see docs/deployment.md) — no production email is claimed until then.
 */
export async function sendEmail(cfg: CommerceConfig, msg: { to: string; subject: string; text: string }) {
  const line = JSON.stringify({ at: new Date().toISOString(), ...msg }) + "\n";
  fs.mkdirSync(cfg.dataDir, { recursive: true });
  fs.appendFileSync(path.join(cfg.dataDir, "outbox.log"), line, { mode: 0o600 });
}
