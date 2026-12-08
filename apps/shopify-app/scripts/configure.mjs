#!/usr/bin/env node
/**
 * `npm run configure`: asks for each setting in plain words and writes the .env file.
 * Press Enter to keep the current value. Safe to run again any time.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { stdin as input, stdout as output } from "node:process";

const ENV = ".env";
const EXAMPLE = ".env.example";

const QUESTIONS = [
  {
    key: "DATABASE_URL",
    title: "Database address",
    help: "From neon.tech: your project > Connect > copy the connection string (turn 'Connection pooling' OFF). Starts with postgresql://",
    check: (v) =>
      /^postgres(ql)?:\/\//.test(v) || "It should start with postgresql://",
  },
  {
    key: "NGROK_AUTHTOKEN",
    title: "ngrok authtoken",
    help: "From dashboard.ngrok.com > Getting Started > Your Authtoken (only the long token, not the whole command).",
    clean: (v) => v.replace(/^ngrok config add-authtoken\s+/, "").trim(),
  },
  {
    key: "NGROK_DOMAIN",
    title: "ngrok address",
    help: "From dashboard.ngrok.com > Domains, e.g. quiet-otter-1234.ngrok-free.app",
    clean: (v) =>
      v
        .replace(/^https?:\/\//, "")
        .replace(/\/.*$/, "")
        .trim(),
    check: (v) =>
      v.includes(".") || "It should look like name-1234.ngrok-free.app",
  },
  {
    key: "ANTHROPIC_API_KEY",
    title: "Claude API key",
    help: "From console.anthropic.com > API keys > Create key. Starts with sk-ant-",
  },
  {
    key: "WHATSAPP_DISPLAY_NUMBER",
    title: "Storemate WhatsApp number",
    help: "The phone number you registered with Meta, with country code, e.g. +91 98100 00000",
  },
  {
    key: "WHATSAPP_PHONE_NUMBER_ID",
    title: "WhatsApp Phone number ID",
    help: "Meta App Dashboard > WhatsApp > API Setup > the 'Phone number ID' under your number (only digits).",
    check: (v) => /^\d+$/.test(v) || "It should be only digits",
  },
  {
    key: "WHATSAPP_ACCESS_TOKEN",
    title: "WhatsApp permanent access token",
    help: "The token you generated for the system user in Meta Business settings. Starts with EAA",
  },
  {
    key: "META_APP_SECRET",
    title: "Meta App secret",
    help: "Meta App Dashboard > App settings > Basic > App secret > Show",
  },
];

function parse(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) values[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
  }
  return values;
}

function setLine(text, key, value) {
  const line = `${key}=${/[\s#"]/.test(value) ? JSON.stringify(value) : value}`;
  const re = new RegExp(`^\\s*${key}\\s*=.*$`, "m");
  return re.test(text)
    ? text.replace(re, line)
    : `${text.trimEnd()}\n${line}\n`;
}

const mask = (v) =>
  !v ? "(not set)" : v.length > 12 ? `${v.slice(0, 6)}…${v.slice(-4)}` : v;

const base = existsSync(ENV)
  ? readFileSync(ENV, "utf8")
  : readFileSync(EXAMPLE, "utf8");
let text = base;
const current = parse(base);

console.log(
  "\nStoremate setup. Paste each value and press Enter. Press Enter alone to keep what's there.\n",
);
// Queue lines as they arrive, so fast typing or pasting several lines never loses an answer.
const rl = createInterface({ input, output, terminal: false });
const lines = [];
const waiting = [];
let closed = false;
rl.on("line", (line) =>
  waiting.length ? waiting.shift()(line) : lines.push(line),
);
rl.on("close", () => {
  closed = true;
  while (waiting.length) waiting.shift()("");
});
const ask = (prompt) => {
  output.write(prompt);
  if (lines.length) return Promise.resolve(lines.shift());
  if (closed) return Promise.resolve("");
  return new Promise((resolve) => waiting.push(resolve));
};
for (const q of QUESTIONS) {
  console.log(
    `\n${q.title}\n  Where: ${q.help}\n  Now: ${mask(current[q.key])}`,
  );
  for (;;) {
    let answer = (await ask("  Paste here: ")).trim();
    if (!answer) break;
    if (q.clean) answer = q.clean(answer);
    const ok = q.check ? q.check(answer) : true;
    if (ok !== true) {
      console.log(`  ${ok}. Try again, or press Enter to skip.`);
      continue;
    }
    text = setLine(text, q.key, answer);
    current[q.key] = answer;
    break;
  }
}
rl.close();

// Things you don't need to type.
if (!current.WHATSAPP_VERIFY_TOKEN) {
  current.WHATSAPP_VERIFY_TOKEN = randomBytes(16).toString("hex");
  text = setLine(text, "WHATSAPP_VERIFY_TOKEN", current.WHATSAPP_VERIFY_TOKEN);
}
if (!current.PLAN_OVERRIDE) text = setLine(text, "PLAN_OVERRIDE", "group");

writeFileSync(ENV, text);
console.log(`
Saved your settings in .env (this file stays on your computer; never share it).

Next: run   npm run storemate
`);
