/**
 * KICE Print Legend renderers:
 * 1. Framed rectangular legend box (bars, lines+markers, markers) with tight KICE print padding
 * 2. Nested concentric circle size legend box (크기 기호 산점도: 호우 일수(일) 등)
 */

import { lineDashArray, renderMarker, resolveFill } from "./patterns";
import { crisp, el, type DefsRegistry, type SvgElement } from "./svg";
import { formatKiceNumber, measureText, richText } from "./text";
import type { KiceFontVoice, KiceTheme } from "./theme";
import type { KiceLegendItem, KiceLegendPosition, KiceSizeLegendSpec } from "../spec/types";

export interface LegendBoxMetrics {
  width: number;
  height: number;
  layout: "row" | "column";
}

export interface LegendPaddingOpts {
  columns?: number;
  swatchSize?: [number, number];
  rowHeight?: number;
  padX?: number;
  padY?: number;
}

const SWATCH_W_LINE = 17;
const SWATCH_W_SQUARE = 10;
const SWATCH_H_SQUARE = 9.5;
const SWATCH_H_WIDE = 8;
const SWATCH_GAP = 4;
const DEFAULT_PAD_X = 6;
const DEFAULT_PAD_Y = 3.5;
const ITEM_GAP = 11;

function swatchWidthFor(items: readonly KiceLegendItem[], swatchStyle?: "square" | "wide"): number {
  if (swatchStyle === "wide") return SWATCH_W_LINE;
  if (swatchStyle === "square") return SWATCH_W_SQUARE;
  return items.some((it) => it.kind === "line") ? SWATCH_W_LINE : SWATCH_W_SQUARE;
}

/** Compute shared column widths so a wrapped legend aligns swatches across rows. */
function legendColumns(items: readonly KiceLegendItem[], count: number, sw: number, fs: number): number[] {
  const widths = Array<number>(Math.min(items.length, Math.max(1, Math.floor(count)))).fill(0);
  items.forEach((item, i) => {
    const col = i % widths.length;
    widths[col] = Math.max(widths[col], sw + SWATCH_GAP + measureLegendLabel(item.label, fs));
  });
  return widths;
}

/** Width estimate calibrated for AppleGothic / SM중고딕 legend labels so left & right box padding stay symmetric */
function measureLegendLabel(label: string, fs: number): number {
  return measureText(label, fs) * 1.09;
}

export function measureLegendBox(
  items: readonly KiceLegendItem[],
  layout: "row" | "column",
  theme: KiceTheme,
  swatchStyle?: "square" | "wide",
  pad?: LegendPaddingOpts,
): LegendBoxMetrics {
  const fs = theme.fontSize.legend - 0.8;
  if (items.length === 0) return { width: 0, height: 0, layout };
  const sw = pad?.swatchSize?.[0] ?? swatchWidthFor(items, swatchStyle);
  const padX = pad?.padX ?? DEFAULT_PAD_X;
  const padY = pad?.padY ?? DEFAULT_PAD_Y;
  const rowH = pad?.rowHeight ?? Math.max(Math.ceil(fs * 1.28), pad?.swatchSize?.[1] ?? 0);

  if (pad?.columns !== undefined) {
    const cols = legendColumns(items, pad.columns, sw, fs);
    return {
      width: Math.ceil(cols.reduce((w, col) => w + col, 0) + (cols.length - 1) * ITEM_GAP + padX * 2),
      height: Math.ceil(Math.ceil(items.length / cols.length) * rowH + padY * 2), layout,
    };
  }
  if (layout === "row") {
    let totalW = padX * 2;
    items.forEach((item, i) => {
      totalW += sw + SWATCH_GAP + measureLegendLabel(item.label, fs);
      if (i < items.length - 1) totalW += ITEM_GAP;
    });
    return { width: Math.ceil(totalW), height: Math.ceil(rowH + padY * 2), layout };
  }

  let maxItemW = 0;
  for (const item of items) {
    maxItemW = Math.max(maxItemW, sw + SWATCH_GAP + measureLegendLabel(item.label, fs));
  }
  return {
    width: Math.ceil(maxItemW + padX * 2),
    height: Math.ceil(items.length * rowH + padY * 2),
    layout,
  };
}

export function renderLegendBox(opts: {
  items: readonly KiceLegendItem[];
  x: number;
  y: number;
  layout: "row" | "column";
  framed?: boolean;
  columns?: number;
  swatchSize?: [number, number];
  rowHeight?: number;
  swatchStyle?: "square" | "wide";
  voice?: KiceFontVoice;
  padX?: number;
  padY?: number;
  theme: KiceTheme;
  defs: DefsRegistry;
}): SvgElement | null {
  const { items, x, y, layout, theme, defs, swatchStyle, voice } = opts;
  if (items.length === 0) return null;
  const framed = opts.framed !== false;
  const padX = opts.padX ?? DEFAULT_PAD_X;
  const padY = opts.padY ?? DEFAULT_PAD_Y;
  const fs = theme.fontSize.legend - 0.8;
  const rowH = opts.rowHeight ?? Math.max(Math.ceil(fs * 1.28), opts.swatchSize?.[1] ?? 0);
  const metrics = measureLegendBox(items, layout, theme, swatchStyle, opts);
  const sw = opts.swatchSize?.[0] ?? swatchWidthFor(items, swatchStyle);
  const children: SvgElement[] = [];

  if (framed) {
    children.push(
      el("rect", {
        x: crisp(x),
        y: crisp(y),
        width: metrics.width,
        height: metrics.height,
        fill: theme.paper,
        stroke: theme.ink,
        "stroke-width": theme.stroke.legendBox,
      }),
    );
  }

  const cols = opts.columns === undefined ? undefined : legendColumns(items, opts.columns, sw, fs);
  let curX = x + padX;
  let curY = y + padY + rowH / 2;

  items.forEach((item, i) => {
    const kind = item.kind ?? "bar";
    if (kind === "bar") {
      const bw = sw;
      const bh = opts.swatchSize?.[1] ?? (swatchStyle === "wide" || sw > SWATCH_W_SQUARE ? SWATCH_H_WIDE : SWATCH_H_SQUARE);
      children.push(
        el("rect", {
          x: crisp(curX),
          y: crisp(curY - bh / 2),
          width: bw,
          height: bh,
          fill: resolveFill(item.fill, defs, theme, i),
          stroke: theme.ink,
          "stroke-width": theme.stroke.barOutline,
        }),
      );
    } else if (kind === "line") {
      children.push(
        el("line", {
          x1: curX,
          y1: curY,
          x2: curX + sw,
          y2: curY,
          stroke: theme.ink,
          "stroke-width": item.strokeWidth ?? theme.stroke.dataLine,
          "stroke-dasharray": lineDashArray(item.lineStyle),
        }),
      );
      if (item.marker && item.marker !== "none") {
        const mk = renderMarker(item.marker, curX + sw / 2, curY, 2.4, theme);
        if (mk) children.push(mk);
      }
    } else {
      const mk = renderMarker(item.marker ?? "circle", curX + sw / 2, curY, 3, theme, {
        fill: item.fill ? resolveFill(item.fill, defs, theme, i) : undefined,
      });
      if (mk) children.push(mk);
    }

    children.push(
      richText(item.label, {
        x: curX + sw + SWATCH_GAP,
        y: curY,
        anchor: "start",
        baseline: "central",
        size: fs,
        voice: voice ?? "gothic",
        theme,
      }),
    );

    if (cols) {
      const col = i % cols.length;
      if (col === cols.length - 1) {
        curX = x + padX;
        curY += rowH;
      } else curX += cols[col] + ITEM_GAP;
    } else if (layout === "row") {
      curX += sw + SWATCH_GAP + measureLegendLabel(item.label, fs) + ITEM_GAP;
    } else {
      curY += rowH;
    }
  });

  return el("g", { class: "kc-legend" }, children);
}

/** Resolve inside-corner legend coordinates within a plot rectangle (inset=0 snaps flush onto plot border) */
export function insideLegendCoords(
  position: Exclude<KiceLegendPosition, "bottom" | "top" | "right" | "none">,
  plot: { x: number; y: number; w: number; h: number },
  metrics: LegendBoxMetrics,
  inset = 5,
): { x: number; y: number } {
  const x0 = Math.round(plot.x);
  const y0 = Math.round(plot.y);
  const x1 = x0 + Math.round(plot.w);
  const y1 = y0 + Math.round(plot.h);
  switch (position) {
    case "top-left":
      return { x: x0 + inset, y: y0 + inset };
    case "top-right":
      return { x: x1 - metrics.width - inset, y: y0 + inset };
    case "bottom-left":
      return { x: x0 + inset, y: y1 - metrics.height - inset };
    case "bottom-right":
      return { x: x1 - metrics.width - inset, y: y1 - metrics.height - inset };
  }
}

/**
 * Render KICE nested concentric bubble-size legend box
 * (matches e.g. 2026-CSAT-hangukji-Q09-F01 `호우 일수(일)` nested circles at bottom tangent).
 */
export function renderBubbleSizeLegend(opts: {
  spec: KiceSizeLegendSpec;
  radiusOf: (v: number) => number;
  x: number;
  y: number;
  theme: KiceTheme;
}): { node: SvgElement; width: number; height: number } {
  const { spec, radiusOf, x, y, theme } = opts;
  const sorted = [...spec.values].sort((a, b) => b - a);
  const maxR = sorted.length > 0 ? Math.max(...sorted.map((v) => radiusOf(v))) : 14;
  const fs = theme.fontSize.legend - 1.2;
  const titleW = measureLegendLabel(spec.title, fs);
  const maxValW = Math.max(...sorted.map((v) => measureText(formatKiceNumber(v), fs - 0.5)), 12);
  const contentW = Math.max(titleW, maxR * 2 + 16 + maxValW);
  const boxW = Math.ceil(contentW + 14);
  const titleH = 17;
  const boxH = Math.ceil(titleH + maxR * 2 + 13);

  const cx = x + 8 + maxR;
  const bottomY = y + boxH - 6;
  const labelX = cx + maxR + 12;

  const children: SvgElement[] = [
    el("rect", {
      x: crisp(x),
      y: crisp(y),
      width: boxW,
      height: boxH,
      fill: theme.paper,
      stroke: theme.ink,
      "stroke-width": theme.stroke.legendBox,
    }),
    richText(spec.title, {
      x: x + boxW / 2,
      y: y + 10.5,
      anchor: "middle",
      size: fs,
      voice: "gothic",
      theme,
    }),
  ];

  // Draw largest to smallest anchored at common bottom tangent
  for (const v of sorted) {
    const r = radiusOf(v);
    const cy = bottomY - r;
    const topY = bottomY - r * 2;
    children.push(
      el("circle", {
        cx,
        cy,
        r,
        fill: theme.paper,
        stroke: theme.ink,
        "stroke-width": 1.15,
      }),
      el("line", {
        x1: cx,
        y1: crisp(topY),
        x2: labelX - 2.5,
        y2: crisp(topY),
        stroke: theme.ink,
        "stroke-width": 0.65,
        "stroke-dasharray": "2 1.5",
      }),
      richText(formatKiceNumber(v), {
        x: labelX,
        y: topY,
        anchor: "start",
        baseline: "central",
        size: fs - 0.5,
        theme,
      }),
    );
  }

  return {
    node: el("g", { class: "kc-size-legend" }, children),
    width: boxW,
    height: boxH,
  };
}
