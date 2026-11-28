import { TOOL_COMPONENTS } from "@fdl/ui";
import { mountWith, defineElementWith, type MountOptions } from "./mount";
export type { MountOptions, MountedTool, ThemeTokens, ThemeName } from "./mount";
export { VERSION } from "./mount";

export const TOOL_IDS = Object.keys(TOOL_COMPONENTS);
export const mountTool = (el: HTMLElement, opts: MountOptions) => mountWith(TOOL_COMPONENTS, el, opts);
export const defineElement = (tag = "fdl-tool") => defineElementWith(TOOL_COMPONENTS, tag);
// Auto-register <fdl-tool> unless the host opts out with window.FDL_NO_AUTO_DEFINE = true before loading.
if (typeof window !== "undefined" && !(window as any).FDL_NO_AUTO_DEFINE) defineElement();
