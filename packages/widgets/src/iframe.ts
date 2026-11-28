/**
 * Self-hosted iframe page script. URL: iframe.html?tool=<id>&theme=light&parentOrigin=https://your-site.example
 * Posts ONLY its content height to the parent, and only to the exact parentOrigin given. Never posts inputs.
 */
import { mountTool } from "./index";

const q = new URLSearchParams(location.search);
const tool = q.get("tool") || "prepay-or-invest";
const theme = (q.get("theme") as "light" | "dark" | "auto") || "light";
const parentOrigin = q.get("parentOrigin");
const el = document.getElementById("app")!;
mountTool(el, { toolId: tool, theme, layout: (q.get("layout") as "full" | "compact") || "full", showHeader: q.get("header") !== "false" });
if (parentOrigin && /^https?:\/\/[^/]+$/.test(parentOrigin) && window.parent !== window) {
  const send = () => window.parent.postMessage({ type: "fdl:height", height: Math.ceil(document.documentElement.scrollHeight) }, parentOrigin);
  new ResizeObserver(send).observe(document.body);
  send();
}
