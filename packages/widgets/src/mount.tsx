import React from "react";
import { createRoot, type Root } from "react-dom/client";
import { ToolEnv, TOOLS, type ToolUIProps } from "@fdl/ui";
// Inlined at build time so the widget needs no extra request and no CDN.
import css from "@fdl/ui/styles.css?inline";

export type ThemeName = "light" | "dark" | "auto";
export interface ThemeTokens {
  primary?: string; secondary?: string; background?: string; surface?: string; text?: string; muted?: string; accent?: string;
  success?: string; warning?: string; border?: string; fontFamily?: string; displayFontFamily?: string; radius?: string; spacing?: string;
}
export interface MountOptions {
  toolId: string;
  theme?: ThemeName | ({ base?: ThemeName } & ThemeTokens);
  layout?: "full" | "compact";
  showHeader?: boolean;
  locale?: "en-IN";
  /** Override non-statutory sample assumptions (e.g. demo amounts, illustrative returns). */
  initialAssumptions?: Record<string, unknown>;
  /** Render inside a Shadow DOM (default true) so host CSS cannot leak in and widget CSS cannot leak out. */
  shadow?: boolean;
  /** Base URL for "related tools" links on your own site, e.g. (slug) => `/calculators/${slug}`. Hidden if omitted. */
  relatedHref?: (slug: string) => string;
}
export interface MountedTool { update(opts: Partial<MountOptions>): void; unmount(): void }

const TOKEN_MAP: Record<keyof ThemeTokens, string> = {
  primary: "--fdl-primary", secondary: "--fdl-secondary", background: "--fdl-background", surface: "--fdl-surface", text: "--fdl-text",
  muted: "--fdl-muted", accent: "--fdl-accent", success: "--fdl-success", warning: "--fdl-warning", border: "--fdl-border",
  fontFamily: "--fdl-font", displayFontFamily: "--fdl-font-display", radius: "--fdl-radius", spacing: "--fdl-space",
};

const EXTRA_CSS = `:host{display:block;contain:layout style}
.fdl-root[data-layout="compact"] .fdl-layout{grid-template-columns:minmax(0,1fr)!important}
.fdl-root[data-layout="compact"] .fdl-inputs{position:static!important;max-height:none!important}`;

let lightDomStyleInjected = false;

function themeAttrs(theme: MountOptions["theme"]): { name: ThemeName; style: Record<string, string> } {
  if (!theme || typeof theme === "string") return { name: (theme as ThemeName) || "light", style: {} };
  const style: Record<string, string> = {};
  for (const [k, v] of Object.entries(theme)) {
    const prop = TOKEN_MAP[k as keyof ThemeTokens];
    if (prop && typeof v === "string" && /^[#(),.%\w\s"'-]+$/.test(v)) style[prop] = v; // reject values that could break out of the declaration
  }
  if (theme.primary) { style["--fdl-series-1"] = theme.primary; style["--fdl-border-strong"] = theme.primary; style["--fdl-focus"] = theme.primary; }
  return { name: theme.base || "light", style };
}

export type ComponentMap = Record<string, React.ComponentType<ToolUIProps>>;

export function mountWith(components: ComponentMap, el: HTMLElement, opts: MountOptions): MountedTool {
  if (!el) throw new Error("mountTool: element is required");
  if (!components[opts.toolId]) throw new Error(`mountTool: tool "${opts.toolId}" is not in this bundle (available: ${Object.keys(components).join(", ")})`);
  let current = { shadow: true, layout: "full", showHeader: true, ...opts } as MountOptions;
  let host: HTMLElement | ShadowRoot;
  if (current.shadow !== false) {
    host = el.shadowRoot ?? el.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = css + EXTRA_CSS;
    host.appendChild(style);
  } else {
    host = el;
    if (!lightDomStyleInjected) {
      const style = document.createElement("style");
      style.setAttribute("data-fdl", "");
      style.textContent = css + EXTRA_CSS.replace(":host{display:block;contain:layout style}", "");
      document.head.appendChild(style);
      lightDomStyleInjected = true;
    }
  }
  const container = document.createElement("div");
  host.appendChild(container);
  const root: Root = createRoot(container);
  const render = () => {
    const t = themeAttrs(current.theme);
    const tool = TOOLS.find((x) => x.id === current.toolId)!;
    root.render(
      <ToolEnv.Provider value={{ hrefFor: current.relatedHref ? (m) => current.relatedHref!(m.slug) : undefined }}>
        <div className="fdl-root" data-theme={t.name} data-layout={current.layout} style={t.style as React.CSSProperties} lang="en-IN">
          {React.createElement(components[tool.id], { key: tool.id, headless: current.showHeader === false, initialInputs: current.initialAssumptions })}
        </div>
      </ToolEnv.Provider>,
    );
  };
  render();
  return {
    update(next) { current = { ...current, ...next }; render(); },
    unmount() { root.unmount(); container.remove(); },
  };
}

/** <fdl-tool tool="prepay-or-invest" theme="dark" layout="compact" header="false"></fdl-tool> */
export function defineElementWith(components: ComponentMap, tagName = "fdl-tool") {
  const mountTool = (el: HTMLElement, o: MountOptions) => mountWith(components, el, o);
  if (typeof customElements === "undefined" || customElements.get(tagName)) return;
  class FdlTool extends HTMLElement {
    static get observedAttributes() { return ["tool", "theme", "layout", "header"]; }
    private m: MountedTool | null = null;
    private opts(): MountOptions {
      return {
        toolId: this.getAttribute("tool") || "",
        theme: (this.getAttribute("theme") as ThemeName) || "light",
        layout: (this.getAttribute("layout") as "full" | "compact") || "full",
        showHeader: this.getAttribute("header") !== "false",
      };
    }
    connectedCallback() { if (!this.m) this.m = mountTool(this, this.opts()); }
    attributeChangedCallback() { if (this.m) { this.m.unmount(); this.shadowRoot?.replaceChildren(); this.m = mountTool(this, this.opts()); } }
    disconnectedCallback() { this.m?.unmount(); this.m = null; this.shadowRoot?.replaceChildren(); }
  }
  customElements.define(tagName, FdlTool);
}

export const VERSION = "0.1.0";
