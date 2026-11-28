/**
 * Base CSS injected once in the browser for kice-chart React components
 * (focus rings, smooth hover dimming, gliding tooltips, reduced-motion respect).
 */

export const kiceBaseCss = `
.kc-root{position:relative;display:inline-block;line-height:0;-webkit-tap-highlight-color:transparent}
.kc-root:focus{outline:none}
.kc-root:focus-visible{outline:2px solid #0D0D0D;outline-offset:3px;border-radius:2px}
.kc-svg{display:block;overflow:visible;user-select:none;-webkit-user-select:none}
.kc-mark{transition:opacity .18s ease,fill .18s ease,stroke .18s ease,stroke-width .18s ease}
.kc-pie-slice{transition:transform .2s cubic-bezier(.22,1,.36,1),opacity .18s ease,stroke-width .16s ease}
.kc-legend-item{transition:opacity .16s ease;cursor:pointer}
.kc-tip{animation:kc-fade .14s ease-out;transition:left .2s cubic-bezier(.22,1,.36,1),top .2s cubic-bezier(.22,1,.36,1)}
.kc-guide{transition:transform .18s cubic-bezier(.22,1,.36,1)}
.kc-still .kc-tip,.kc-still .kc-guide,.kc-still .kc-mark,.kc-still .kc-pie-slice,.kc-still .kc-legend-item{transition:none;animation:none}
@media (prefers-reduced-motion: reduce){.kc-mark,.kc-pie-slice,.kc-tip,.kc-guide,.kc-legend-item{transition:none;animation:none}}
@keyframes kc-fade{from{opacity:0}to{opacity:1}}
`;

let injected = false;

/** Inserts <style id="kc-base"> once in the browser. */
export function ensureKiceStyles(): void {
  if (injected || typeof document === "undefined") return;
  injected = true;
  if (document.getElementById("kc-base")) return;
  const el = document.createElement("style");
  el.id = "kc-base";
  el.textContent = kiceBaseCss;
  document.head.appendChild(el);
}
