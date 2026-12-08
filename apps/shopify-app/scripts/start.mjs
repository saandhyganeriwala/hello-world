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
 ngrok is connected. Don't paste anything into Meta yet:
 Storemate still has to start. A "READY" message will appear below
 when it's time.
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

// Tell the merchant exactly when Meta's "Verify and save" will work: check our own webhook
// through the public ngrok address (the same request Meta makes) until Storemate answers.
if (listener && env.WHATSAPP_VERIFY_TOKEN) {
  const callbackUrl = `${listener.url()}/webhooks/whatsapp`;
  const probe = `${callbackUrl}?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(env.WHATSAPP_VERIFY_TOKEN)}&hub.challenge=storemate-ready`;
  const startedAt = Date.now();
  const timer = setInterval(async () => {
    if (Date.now() - startedAt > 15 * 60 * 1000) return clearInterval(timer);
    try {
      const res = await fetch(probe, {
        headers: { "ngrok-skip-browser-warning": "1" },
      });
      if (res.ok && (await res.text()).trim() === "storemate-ready") {
        clearInterval(timer);
        const line = "#".repeat(72);
        console.log(`\n\n${line}
 READY: Storemate is running. Now go to Meta's "Configure Webhooks" screen:

   Callback URL:  ${callbackUrl}
   Verify token:  ${env.WHATSAPP_VERIFY_TOKEN}

 Paste both, click "Verify and save", and keep this window open.
 (You only need to do this once. Your ngrok address doesn't change.)
${line}\n`);
      }
    } catch {
      // not up yet
    }
  }, 3000);
  child.on("exit", () => clearInterval(timer));
}

const stop = async (code = 0) => {
  if (listener) await listener.close().catch(() => undefined);
  process.exit(code);
};
child.on("exit", (code) => void stop(code ?? 0));
process.on("SIGINT", () => {
  child.kill("SIGINT");
});
