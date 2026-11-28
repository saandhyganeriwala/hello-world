/**
 * Host-page helper for the iframe embed. Usage:
 *   <iframe id="fdl" src="https://tools.your-site.example/fdl/iframe.html?tool=emergency-fund&parentOrigin=https://www.your-site.example"></iframe>
 *   <script src="/fdl/fdl-iframe-host.js"></script>
 *   <script>FDLIframe.autoResize(document.getElementById('fdl'), 'https://tools.your-site.example')</script>
 * Accepts messages only from the iframe's exact origin and only of type fdl:height with a sane number.
 */
export function autoResize(frame: HTMLIFrameElement, frameOrigin: string) {
  const onMsg = (e: MessageEvent) => {
    if (e.origin !== frameOrigin || e.source !== frame.contentWindow) return;
    const d = e.data;
    if (!d || d.type !== "fdl:height" || typeof d.height !== "number" || !(d.height > 0 && d.height < 20000)) return;
    frame.style.height = `${d.height}px`;
  };
  window.addEventListener("message", onMsg);
  frame.style.width = "100%"; frame.style.border = "0";
  return () => window.removeEventListener("message", onMsg);
}
(window as any).FDLIframe = { autoResize };
