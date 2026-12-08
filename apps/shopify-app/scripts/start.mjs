#!/usr/bin/env node
/**
 * `npm run storemate`: starts everything for local testing in one go.
 *  1. Opens your ngrok address (so WhatsApp/Meta can reach Storemate on this computer).
 *  2. Starts the Shopify CLI, which runs Storemate and connects it to your dev store.
 * Stop with Ctrl + C.
 */
import { existsSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";

const env = {};
if (!existsSync(".env")) {
  console.log("\nNo settings yet. Run   npm run configure   first.\n");
  process.exit(1);
}
for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && m[2] !== "") env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
}
for (const [k, v] of Object.entries(env))
  if (process.env[k] === undefined) process.env[k] = v;

if (!existsSync("node_modules")) {
  console.log("\nRun   npm install   first (one time).\n");
  process.exit(1);
}
if (!env.DATABASE_URL) {
  console.log(
    "\nThe database address is missing. Run   npm run configure   and paste it.\n",
  );
  process.exit(1);
}

const missingWhatsApp = [
  "WHATSAPP_PHONE_NUMBER_ID",
  "WHATSAPP_ACCESS_TOKEN",
  "META_APP_SECRET",
].filter((k) => !env[k]);
if (missingWhatsApp.length) {
  console.log(
    `\nNote: WhatsApp settings missing (${missingWhatsApp.join(", ")}).`,
  );
  console.log(
    "Storemate will still start; WhatsApp messages are only shown in this window, not sent.\n",
  );
}

let listener = null;
if (env.NGROK_AUTHTOKEN && env.NGROK_DOMAIN) {
  try {
    const ngrok = (await import("@ngrok/ngrok")).default;
    listener = await ngrok.forward({
      addr: 3000,
      authtoken: env.NGROK_AUTHTOKEN,
      domain: env.NGROK_DOMAIN,
    });
    const url = listener.url();
    const line = "=".repeat(72);
    console.log(`\n${line}
 ngrok is connected. In Meta's "Configure Webhooks" screen, use:

   Callback URL:  ${url}/webhooks/whatsapp
   Verify token:  ${env.WHATSAPP_VERIFY_TOKEN ?? "(run npm run configure to create one)"}

 Click "Verify and save" once the Shopify part below says it is ready.
${line}\n`);
  } catch (error) {
    console.log(`\nCouldn't connect ngrok: ${error?.message ?? error}`);
    console.log(
      "Check the ngrok authtoken and address (npm run configure). Continuing without WhatsApp webhooks.\n",
    );
  }
} else {
  console.log(
    "\nngrok isn't set up (npm run configure), so WhatsApp can't reach Storemate yet. Continuing.\n",
  );
}

console.log(
  "Starting Shopify CLI. The first time it asks you to log in and create the app.\n",
);
const child = spawn("npx", ["shopify", "app", "dev"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: process.env,
});

const stop = async (code = 0) => {
  if (listener) await listener.close().catch(() => undefined);
  process.exit(code);
};
child.on("exit", (code) => void stop(code ?? 0));
process.on("SIGINT", () => {
  child.kill("SIGINT");
});
