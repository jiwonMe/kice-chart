/**
 * Crisp B&W print SVG fill patterns, line dash styles, and point markers.
 * Ensures multi-series KICE figures remain 100% legible in monochrome print.
 */

import { el, type DefsRegistry, type SvgElement } from "./svg";
import type { KiceTheme } from "./theme";

export type KiceFillStyle =
  | "solid-light"
  | "solid-mid"
  | "solid-dark"
  | "solid-black"
  | "solid-white"
  | "hatch-45"
  | "hatch-135"
  | "crosshatch"
  | "plus"
  | "dots"
  | "h-stripe"
  | "v-stripe";

export type KiceLineStyle = "solid" | "dashed" | "dotted" | "dashdot";

export type KiceMarkerShape =
  | "none"
  | "circle"
  | "circle-open"
  | "square"
  | "square-open"
  | "triangle"
  | "triangle-open"
  | "diamond"
  | "diamond-open"
  | "cross";

/** Default series fill sequence modeled on real KICE stacked & grouped bar charts (e.g. 2023-JUN-hangukji-Q13) */
export const DEFAULT_BAR_FILLS: readonly KiceFillStyle[] = [
  "solid-mid",
  "solid-dark",
  "hatch-45",
  "solid-white",
  "dots",
  "hatch-135",
  "solid-light",
  "crosshatch",
];

/** Default line dash sequence for multi-series line charts */
export const DEFAULT_LINE_STYLES: readonly KiceLineStyle[] = ["solid", "dashed", "dotted", "dashdot"];

/** Default point marker sequence for KICE line & scatter charts */
export const DEFAULT_MARKER_SHAPES: readonly KiceMarkerShape[] = [
  "circle",
  "square",
  "triangle",
  "circle-open",
  "square-open",
  "triangle-open",
  "diamond",
  "diamond-open",
];

export function lineDashArray(style: KiceLineStyle | undefined): string | undefined {
  switch (style) {
    case "dashed":
      return "5 3";
    case "dotted":
      return "1.5 2.5";
    case "dashdot":
      return "6 2.5 1.5 2.5";
    default:
      return undefined;
  }
}

/**
 * Resolve a KiceFillStyle (or raw hex color) into an SVG `fill` attribute value,
 * registering any required `<pattern>` in `defs`.
 */
export function resolveFill(fillStyle: KiceFillStyle | string | undefined, defs: DefsRegistry, theme: KiceTheme, fallbackIndex = 0): string {
  const style = fillStyle ?? DEFAULT_BAR_FILLS[fallbackIndex % DEFAULT_BAR_FILLS.length];
  switch (style) {
    case "solid-white":
      return theme.fills.white;
    case "solid-light":
      return theme.fills.light;
    case "solid-mid":
      return theme.fills.mid;
    case "solid-dark":
      return theme.fills.dark;
    case "solid-black":
      return theme.fills.black;
    case "hatch-45":
    case "hatch-135": {
      const size = Math.max(0.1, theme.hatch?.spacing ?? 5.2);
      // Center the stroke in the tile: an SVG pattern clips the half outside
      // its bounds if the rule sits at x=0 (noticeably faint on print).
      const weight = Math.min(size, Math.max(0, theme.hatch?.strokeWidth ?? 1.15));
      const suffix = theme.hatch ? `-${size}-${weight}` : "";
      const id = defs.add(
        `pat-${style}${suffix}`,
        el("pattern", { width: size, height: size, patternUnits: "userSpaceOnUse", patternTransform: style === "hatch-45" ? "rotate(45)" : "rotate(-45)" },
          el("rect", { width: size, height: size, fill: theme.paper }),
          el("line", { x1: size / 2, y1: 0, x2: size / 2, y2: size, stroke: theme.ink, "stroke-width": weight }),
        ),
      );
      return `url(#${id})`;
    }
    case "crosshatch": {
      const size = Math.max(0.1, theme.hatch?.spacing ?? 6.5);
      const weight = Math.min(size, Math.max(0, theme.hatch?.strokeWidth ?? 1.05));
      const suffix = theme.hatch ? `-${size}-${weight}` : "";
      const id = defs.add(
        `pat-crosshatch${suffix}`,
        el(
          "pattern",
          { width: size, height: size, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" },
          el("rect", { width: size, height: size, fill: theme.paper }),
          el("line", { x1: size / 2, y1: 0, x2: size / 2, y2: size, stroke: theme.ink, "stroke-width": weight }),
          el("line", { x1: 0, y1: size / 2, x2: size, y2: size / 2, stroke: theme.ink, "stroke-width": weight }),
        ),
      );
      return `url(#${id})`;
    }
    case "plus": {
      const id = defs.add("pat-plus", el("pattern", { width: 22, height: 22, patternUnits: "userSpaceOnUse" },
        el("rect", { width: 22, height: 22, fill: theme.paper }),
        el("path", { d: "M2 6h8 M6 2v8 M13 17h8 M17 13v8", fill: "none", stroke: theme.ink, "stroke-width": 1.6 })));
      return `url(#${id})`;
    }
    case "dots": {
      const size = Math.max(2, theme.dots?.spacing ?? 11.5);
      const r = Math.min(size / 4, Math.max(0.2, theme.dots?.radius ?? 0.95));
      const suffix = theme.dots ? `-${size}-${r}` : "";
      const id = defs.add(
        `pat-dots${suffix}`,
        el(
          "pattern",
          { width: size, height: size, patternUnits: "userSpaceOnUse" },
          el("rect", { width: size, height: size, fill: theme.paper }),
          el("circle", { cx: size * 0.25, cy: size * 0.25, r, fill: theme.ink }),
          el("circle", { cx: size * 0.75, cy: size * 0.75, r, fill: theme.ink }),
        ),
      );
      return `url(#${id})`;
    }
    case "h-stripe": {
      const id = defs.add(
        "pat-h-stripe",
        el(
          "pattern",
          { width: 5, height: 5, patternUnits: "userSpaceOnUse" },
          el("rect", { width: 5, height: 5, fill: theme.paper }),
          el("line", { x1: 0, y1: 2.5, x2: 5, y2: 2.5, stroke: theme.ink, "stroke-width": 1.2 }),
        ),
      );
      return `url(#${id})`;
    }
    case "v-stripe": {
      const id = defs.add(
        "pat-v-stripe",
        el(
          "pattern",
          { width: 5, height: 5, patternUnits: "userSpaceOnUse" },
          el("rect", { width: 5, height: 5, fill: theme.paper }),
          el("line", { x1: 2.5, y1: 0, x2: 2.5, y2: 5, stroke: theme.ink, "stroke-width": 1.2 }),
        ),
      );
      return `url(#${id})`;
    }
    default:
      return style;
  }
}

/** Render a crisp geometric KICE point marker centered at (cx, cy) */
export function renderMarker(
  shape: KiceMarkerShape,
  cx: number,
  cy: number,
  r: number,
  theme: KiceTheme,
  opts: { fill?: string; stroke?: string; strokeWidth?: number } = {},
): SvgElement | null {
  if (shape === "none") return null;
  const ink = opts.stroke ?? theme.ink;
  const sw = opts.strokeWidth ?? 1.1;
  const isOpen = shape.endsWith("-open");
  const fill = opts.fill ?? (isOpen ? theme.paper : ink);

  switch (shape) {
    case "circle":
    case "circle-open":
      return el("circle", { cx, cy, r, fill, stroke: ink, "stroke-width": sw });
    case "square":
    case "square-open":
      return el("rect", {
        x: cx - r,
        y: cy - r,
        width: r * 2,
        height: r * 2,
        fill,
        stroke: ink,
        "stroke-width": sw,
      });
    case "triangle":
    case "triangle-open": {
      const h = r * 1.18;
      const w = r * 1.18;
      const d = `M ${cx} ${cy - h} L ${cx + w} ${cy + h * 0.82} L ${cx - w} ${cy + h * 0.82} Z`;
      return el("path", { d, fill, stroke: ink, "stroke-width": sw, "stroke-linejoin": "miter" });
    }
    case "diamond":
    case "diamond-open": {
      const k = r * 1.2;
      const d = `M ${cx} ${cy - k} L ${cx + k} ${cy} L ${cx} ${cy + k} L ${cx - k} ${cy} Z`;
      return el("path", { d, fill, stroke: ink, "stroke-width": sw, "stroke-linejoin": "miter" });
    }
    case "cross": {
      const k = r * 0.95;
      return el("path", {
        d: `M ${cx - k} ${cy - k} L ${cx + k} ${cy + k} M ${cx + k} ${cy - k} L ${cx - k} ${cy + k}`,
        fill: "none",
        stroke: ink,
        "stroke-width": sw * 1.2,
      });
    }
  }
}

/** Register sharp KICE filled axis/path arrowhead marker in `<defs>` (fixed crisp print size via userSpaceOnUse) */
export function registerArrowMarker(defs: DefsRegistry, theme: KiceTheme, key = "arrow", scale = 1): string {
  return defs.add(
    key,
    el(
      "marker",
      {
        viewBox: "0 0 10 8",
        refX: scale > 1 ? 9.2 : 8.6,
        refY: 4,
        markerWidth: 9.8 * scale,
        markerHeight: 7.6 * scale,
        markerUnits: "userSpaceOnUse",
        orient: "auto",
      },
      el("path", { d: "M 0 0.6 L 9.8 4 L 0 7.4 L 2.4 4 Z", fill: theme.ink }),
    ),
  );
}

/** Register coordinate-axis arrowhead marker using `theme.axisArrowScale` (default 2x). */
export function registerAxisArrowMarker(defs: DefsRegistry, theme: KiceTheme, key = "axis-arrow"): string {
  return registerArrowMarker(defs, theme, key, theme.axisArrowScale ?? 2);
}

/** Register reverse start-arrowhead marker (SVG 1.1 compatible for double-headed arrows) */
export function registerStartArrowMarker(defs: DefsRegistry, theme: KiceTheme, key = "arrow-start", scale = 1): string {
  return defs.add(
    key,
    el(
      "marker",
      {
        viewBox: "0 0 10 8",
        refX: scale > 1 ? 0.8 : 1.4,
        refY: 4,
        markerWidth: 9.8 * scale,
        markerHeight: 7.6 * scale,
        markerUnits: "userSpaceOnUse",
        orient: "auto",
      },
      el("path", { d: "M 10 0.6 L 0.2 4 L 10 7.4 L 7.6 4 Z", fill: theme.ink }),
    ),
  );
}

/** Render a crisp sinusoidal wavy photon arrow from (x1, y) to (x2, y) */
export function renderWavyArrow(x1: number, y: number, x2: number, defs: DefsRegistry, theme: KiceTheme, waves = 3, amp = 3.2): SvgElement {
  const arrowId = registerArrowMarker(defs, theme);
  const len = x2 - x1;
  const segLen = (len - 5) / (waves * 2);
  const parts: string[] = [`M ${x1} ${y}`];
  for (let i = 0; i < waves * 2; i++) {
    const sx = x1 + i * segLen;
    const ex = sx + segLen;
    const cx = (sx + ex) / 2;
    const cy = y + (i % 2 === 0 ? -amp : amp);
    parts.push(`Q ${cx} ${cy} ${ex} ${y}`);
  }
  parts.push(`L ${x2} ${y}`);
  return el("path", {
    d: parts.join(" "),
    fill: "none",
    stroke: theme.ink,
    "stroke-width": 1.15,
    "marker-end": `url(#${arrowId})`,
  });
}
