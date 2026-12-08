import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

/**
 * Loads apps/shopify-app/.env for local development. Variables already set (for example the
 * SHOPIFY_* values the Shopify CLI injects) are never overridden, and empty values are ignored.
 * In production there is no .env file and the platform's environment variables are used.
 */
const file = join(process.cwd(), ".env");
if (existsSync(file)) {
  const values = parseEnv(readFileSync(file, "utf8"));
  for (const [key, value] of Object.entries(values)) {
    if (value !== "" && (process.env[key] === undefined || process.env[key] === "")) process.env[key] = value;
  }
}

export {};
