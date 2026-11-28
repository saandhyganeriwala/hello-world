#!/usr/bin/env node
/**
 * Assembles the developer-edition ZIP:
 *   dist/                      all built widget assets (from packages/widgets/dist)
 *   tools/<toolId>/            ten individually usable packages: script + css + offline demo page
 *   react/                     React component build + css
 *   source/                    TypeScript source of engine, tax rules, UI, widgets, tests and fixtures
 *   examples/ docs/            integration examples and documentation
 *   LICENSE.md (draft) THIRD_PARTY_NOTICES.md RELEASE_NOTES.md manifest.json (sha256 of every file)
 * Fails if anything that looks like a secret is found.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const version = JSON.parse(fs.readFileSync(path.join(root, "packages/widgets/package.json"), "utf8")).version;
const outRoot = path.join(root, "release");
const name = "financial-decision-lab-developer-edition";
const out = path.join(outRoot, name);
const widgetsDist = path.join(root, "packages/widgets/dist");
if (!fs.existsSync(path.join(widgetsDist, "manifest.json"))) { console.error("Run `pnpm build:widgets` first."); process.exit(1); }
fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const SKIP = new Set(["node_modules", ".next", "dist", ".data", ".data-e2e", "test-results", ".gen", ".turbo"]);
function copyDir(src, dst, filter = () => true) {
  fs.mkdirSync(dst, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    if (SKIP.has(f) || f.startsWith(".env")) continue;
    const s = path.join(src, f), d = path.join(dst, f);
    if (fs.statSync(s).isDirectory()) copyDir(s, d, filter); else if (filter(s)) fs.copyFileSync(s, d);
  }
}

// 1. built assets
copyDir(widgetsDist, path.join(out, "dist"));
// 2. per-tool packages
const css = fs.readFileSync(path.join(widgetsDist, "fdl-widgets.css"), "utf8");
for (const f of fs.readdirSync(path.join(widgetsDist, "tools"))) {
  const id = f.replace(".iife.js", "");
  const dir = path.join(out, "tools", id);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(widgetsDist, "tools", f), path.join(dir, `${id}.js`));
  fs.writeFileSync(path.join(dir, "fdl-widgets.css"), css);
  fs.writeFileSync(path.join(dir, "index.html"), `<!doctype html>\n<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${id} — demo</title><style>body{margin:0;padding:16px;max-width:1200px;margin:auto;font-family:system-ui}</style></head>\n<body>\n<!-- Works offline: open this file directly. -->\n<fdl-tool tool="${id}" theme="auto"></fdl-tool>\n<script src="./${id}.js"></script>\n</body></html>\n`);
  fs.writeFileSync(path.join(dir, "README.md"), `# ${id}\n\nStandalone package for one tool.\n\n\`\`\`html\n<fdl-tool tool="${id}"></fdl-tool>\n<script src="${id}.js"></script>\n\`\`\`\n\nOr \`FDL.mountTool(element, { theme, layout, showHeader, initialAssumptions })\` — \`toolId\` is fixed to \`${id}\` in this file. See ../../docs/integration.md.\n`);
}
// 3. react
fs.mkdirSync(path.join(out, "react"), { recursive: true });
fs.copyFileSync(path.join(widgetsDist, "react/index.js"), path.join(out, "react/index.js"));
fs.writeFileSync(path.join(out, "react/fdl-widgets.css"), css);
fs.writeFileSync(path.join(out, "react/package.json"), JSON.stringify({ name: "fdl-widgets-react", version, type: "module", main: "index.js", peerDependencies: { react: ">=18", "react-dom": ">=18" }, sideEffects: ["*.css"] }, null, 2));
// 4. source
for (const p of ["finance-engine", "tax-rules", "ui", "widgets", "test-fixtures"]) copyDir(path.join(root, "packages", p), path.join(out, "source/packages", p));
for (const f of ["package.json", "pnpm-workspace.yaml", "pnpm-lock.yaml", "tsconfig.base.json", "tsconfig.json", "vitest.config.ts"]) if (fs.existsSync(path.join(root, f))) fs.copyFileSync(path.join(root, f), path.join(out, "source", f));
// the release source is engine/UI/widgets only; strip the website workspace and its test path from copied config
const vc = path.join(out, "source/vitest.config.ts");
fs.writeFileSync(vc, fs.readFileSync(vc, "utf8").replace(', "apps/web/test/**/*.test.ts"', "").replace(/\n\s*"@\/": [^\n]+/, ""));
const pw = path.join(out, "source/pnpm-workspace.yaml");
fs.writeFileSync(pw, 'packages:\n  - "packages/*"\n');
// 5. examples + docs
copyDir(path.join(root, "packages/widgets/examples"), path.join(out, "examples"));
// examples reference ../../dist relative to packages/widgets/examples; in the ZIP dist/ sits at the root
for (const f of ["html/index.html"]) { const p = path.join(out, "examples", f); fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(/\.\.\/\.\.\/dist\//g, "../../dist/")); }
copyDir(path.join(root, "docs"), path.join(out, "docs"));
// 6. legal + notes
fs.copyFileSync(path.join(root, "docs/commercial/license-draft.md"), path.join(out, "LICENSE.md"));
const notices = ["react", "react-dom", "scheduler"].map((pkg) => {
  const dir = fs.readdirSync(path.join(root, "node_modules/.pnpm")).find((d) => d.startsWith(`${pkg}@`));
  const base = path.join(root, "node_modules/.pnpm", dir, "node_modules", pkg);
  const pj = JSON.parse(fs.readFileSync(path.join(base, "package.json"), "utf8"));
  const lic = fs.existsSync(path.join(base, "LICENSE")) ? fs.readFileSync(path.join(base, "LICENSE"), "utf8") : "";
  return `## ${pkg} ${pj.version} — ${pj.license}\n\n${lic}`;
});
fs.writeFileSync(path.join(out, "THIRD_PARTY_NOTICES.md"), `# Third-party notices\n\nThe built widget files bundle the following open-source components. Development-only tools (TypeScript, Vite, Vitest, Playwright, Next.js) are not redistributed in the built assets.\n\n${notices.join("\n\n")}\n`);
fs.copyFileSync(path.join(root, "docs/RELEASE_NOTES.md"), path.join(out, "RELEASE_NOTES.md"));
fs.writeFileSync(path.join(out, "README.md"), `# Financial Decision Lab — developer edition v${version}\n\nStart here:\n\n- Open \`tools/<toolId>/index.html\` in a browser (works offline).\n- \`examples/\` — plain HTML, React, Next.js and WordPress/iframe.\n- \`docs/integration.md\` — options, theming tokens, iframe, tax versioning.\n- \`source/\` — \`pnpm install && pnpm test && pnpm build:widgets\`.\n\nLicence: see LICENSE.md (draft until approved by the licensor). No runtime calls to the licensor's servers. Not financial advice.\n`);

// 7. secret scan
const secretRe = /(rzp_(live|test)_[A-Za-z0-9]{6,}|RAZORPAY_KEY_SECRET\s*=\s*\S+|-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-ant-[A-Za-z0-9]|AKIA[0-9A-Z]{16})/;
const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push(p); } };
walk(out);
const hits = files.filter((f) => /\.(js|ts|tsx|json|md|html|mjs|css|yaml|txt)$/.test(f) && secretRe.test(fs.readFileSync(f, "utf8").replace(/rzp_test_…|rzp_test_abc|rzp_live_x|rzp_test_\.\.\./g, "")));
if (hits.length) { console.error("Possible secrets found:\n" + hits.join("\n")); process.exit(1); }
for (const f of files) if (/[^\w.\-/]/.test(path.relative(out, f))) { console.error("Unsafe filename: " + f); process.exit(1); }

// 8. manifest
const manifest = { name, version, builtAt: new Date().toISOString(), files: files.map((p) => ({ path: path.relative(out, p), bytes: fs.statSync(p).size, sha256: crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex") })) };
fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2));
execFileSync("zip", ["-qr", `${name}.zip`, name], { cwd: outRoot });
const zip = path.join(outRoot, `${name}.zip`);
const sha = crypto.createHash("sha256").update(fs.readFileSync(zip)).digest("hex");
fs.writeFileSync(`${zip}.sha256`, `${sha}  ${name}.zip\n`);
console.log(`release/${name}.zip  ${(fs.statSync(zip).size / 1024 / 1024).toFixed(2)} MB  ${manifest.files.length} files  sha256 ${sha.slice(0, 16)}…`);
