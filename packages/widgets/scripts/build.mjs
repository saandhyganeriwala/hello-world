/**
 * Builds distributable widget assets (no CDN, no runtime calls):
 *   dist/fdl-widgets.js        ESM, all tools
 *   dist/fdl-widgets.iife.js   classic <script>, global `FDL`, auto-defines <fdl-tool>
 *   dist/tools/<id>.iife.js    one tool per file (global `FDL`)
 *   dist/fdl-widgets.css       stylesheet for the React component / non-shadow mode
 *   dist/iframe.html + iframe.js, dist/fdl-iframe-host.js
 *   dist/react/index.js        React component (react/react-dom external)
 */
import { build } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const dist = path.join(root, "dist");
const uiSrc = path.resolve(root, "../ui/src");
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, "tools"), { recursive: true });
const gen = path.join(root, ".gen");
fs.rmSync(gen, { recursive: true, force: true });
fs.mkdirSync(gen, { recursive: true });

const alias = [
  { find: /^@fdl\/finance-engine$/, replacement: path.resolve(root, "../finance-engine/src/index.ts") },
  { find: /^@fdl\/tax-rules$/, replacement: path.resolve(root, "../tax-rules/src/index.ts") },
  { find: /^@fdl\/ui\/styles\.css/, replacement: path.join(uiSrc, "styles.css") },
  { find: /^@fdl\/ui$/, replacement: path.join(uiSrc, "index.ts") },
];
const common = (extra = {}) => ({
  configFile: false, logLevel: "warn", root,
  resolve: { alias },
  plugins: [react()],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  ...extra,
});

async function lib(entry, name, fileName, formats, outDir = dist, external = []) {
  await build(common({
    build: {
      outDir, emptyOutDir: false, minify: true, sourcemap: false, target: "es2019",
      lib: { entry, name, formats, fileName },
      rollupOptions: { external, output: { inlineDynamicImports: true } },
    },
  }));
}

// Full bundle
await lib(path.join(root, "src/index.ts"), "FDL", (f) => (f === "es" ? "fdl-widgets.js" : "fdl-widgets.iife.js"), ["es", "iife"]);

// Per-tool bundles
const uiTools = fs.readFileSync(path.join(uiSrc, "ToolRenderer.tsx"), "utf8");
const pairs = [...uiTools.matchAll(/"([a-z-]+)":\s*(T\d+)/g)].map((m) => [m[1], m[2]]);
const imports = Object.fromEntries([...uiTools.matchAll(/import (T\d+) from "(\.\/tools\/[^"]+)"/g)].map((m) => [m[1], m[2]]));
for (const [id, comp] of pairs) {
  const entry = path.join(gen, `${id}.ts`);
  fs.writeFileSync(entry, `import C from ${JSON.stringify(path.join(uiSrc, imports[comp].replace("./", "")))};
import { mountWith, defineElementWith, type MountOptions } from ${JSON.stringify(path.join(root, "src/mount"))};
const map = { ${JSON.stringify(id)}: C };
export const TOOL_IDS = [${JSON.stringify(id)}];
export const mountTool = (el: HTMLElement, opts: Omit<MountOptions, "toolId"> & { toolId?: string }) => mountWith(map, el, { ...opts, toolId: ${JSON.stringify(id)} });
export const defineElement = (tag = "fdl-tool") => defineElementWith(map, tag);
if (typeof window !== "undefined" && !(window as any).FDL_NO_AUTO_DEFINE) defineElement();
`);
  await lib(entry, "FDL", () => `${id}.iife.js`, ["iife"], path.join(dist, "tools"));
}

// Iframe page + host helper
await lib(path.join(root, "src/iframe.ts"), "FDLFrame", () => "iframe.js", ["iife"]);
await lib(path.join(root, "src/iframe-host.ts"), "FDLIframeHost", () => "fdl-iframe-host.js", ["iife"]);
fs.writeFileSync(path.join(dist, "iframe.html"), `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><title>Financial tool</title><style>html,body{margin:0;background:transparent}body{padding:8px}</style></head>
<body><div id="app"></div><script src="./iframe.js"></script></body></html>\n`);

// React component (externals)
await lib(path.join(root, "src/react.tsx"), "FDLReact", () => "index.js", ["es"], path.join(dist, "react"), ["react", "react-dom", "react/jsx-runtime", "react-dom/client"]);

// CSS
fs.copyFileSync(path.join(uiSrc, "styles.css"), path.join(dist, "fdl-widgets.css"));
fs.rmSync(gen, { recursive: true, force: true });

// Manifest with sizes + sha256
import crypto from "node:crypto";
const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push(p); } };
walk(dist);
const manifest = { name: "fdl-widgets", version: JSON.parse(fs.readFileSync(path.join(root, "package.json"))).version, builtAt: new Date().toISOString(), tools: pairs.map(([id]) => id),
  files: files.map((p) => ({ path: path.relative(dist, p), bytes: fs.statSync(p).size, sha256: crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex") })) };
fs.writeFileSync(path.join(dist, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(`built ${manifest.files.length} files:`);
for (const f of manifest.files) console.log(`  ${f.path.padEnd(36)} ${(f.bytes / 1024).toFixed(1)} KB`);
