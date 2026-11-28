/**
 * kice-area: Stacked / 100% Composition Area & Mass-Fraction Curve Chart
 * Covers KICE reference: 누적 면적 그래프 (3 refs, e.g. 2026-JUN-earth1-Q13-F01)
 */

import { renderAnnotationsOver, renderAnnotationsUnder } from "../core/annotations";
import {
  buildKiceDocument,
  measureChrome,
  measureYAxisMargin,
  renderNumericXAxis,
  renderNumericYAxis,
  renderPlotBorder,
  resolveTicks,
  type PlotRect,
} from "../core/frame";
import { insideLegendCoords, measureLegendBox, renderLegendBox } from "../core/legend";
import { DEFAULT_BAR_FILLS, lineDashArray, registerArrowMarker, resolveFill } from "../core/patterns";
import { extent, niceDomain, scaleLinear } from "../core/scale";
import { DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceAreaSpec, KiceLegendItem } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKiceArea(spec: KiceAreaSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const frame = spec.frame ?? "box";
  const pad = spec.padding ?? 8;
  const W = spec.width ?? 340;
  const chrome = measureChrome(spec, theme);

  const normalized = spec.series.map((s) => ({
    ...s,
    pts: s.points.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : p)),
  }));

  const isStacked = spec.stacked ?? normalized.length > 1;
  const isPercent = spec.percent ?? false;

  // Compute stacked bands when stacked=true
  const xs = normalized[0]?.pts.map((p) => p.x) ?? [0, 1];
  const bands: { x: number; y0: number; y1: number }[][] = [];
  if (isStacked) {
    const totals = xs.map((_, xi) => normalized.reduce((acc, s) => acc + Math.max(0, s.pts[xi]?.y ?? 0), 0) || 1);
    const acc = new Array<number>(xs.length).fill(0);
    for (const s of normalized) {
      const band = xs.map((x, xi) => {
        const raw = Math.max(0, s.pts[xi]?.y ?? 0);
        const v = isPercent ? (raw / totals[xi]) * 100 : raw;
        const y0 = acc[xi];
        const y1 = y0 + v;
        acc[xi] = y1;
        return { x, y0, y1 };
      });
      bands.push(band);
    }
  } else {
    for (const s of normalized) {
      bands.push(s.pts.map((p) => ({ x: p.x, y0: 0, y1: p.y })));
    }
  }

  const allX = bands.flatMap((b) => b.map((p) => p.x));
  const allY = bands.flatMap((b) => b.flatMap((p) => [p.y0, p.y1]));

  const xDom: [number, number] = spec.xAxis?.domain ?? extent(allX);
  const yDom: [number, number] = isPercent
    ? [0, 100]
    : spec.yAxis?.domain ?? niceDomain(...extent(allY), 4, { zero: true });

  const yTicks = resolveTicks(scaleLinear(yDom, [100, 0]), spec.yAxis, 4);
  const xTicks = resolveTicks(scaleLinear(xDom, [0, 100]), spec.xAxis, 5);

  const defaultLegendPos = normalized.length > 1 ? "bottom" : "none";
  const legendPos = spec.legend?.position ?? defaultLegendPos;
  const legendItems: KiceLegendItem[] =
    spec.legend?.items ??
    normalized.map((s, i) => ({
      label: s.label,
      kind: "bar" as const,
      fill: s.fill ?? DEFAULT_BAR_FILLS[i % DEFAULT_BAR_FILLS.length],
    }));
  const legendLayout = spec.legend?.layout ?? (legendPos === "bottom" || legendPos === "top" ? "row" : "column");
  const legendMetrics = legendPos !== "none" ? measureLegendBox(legendItems, legendLayout, theme) : { width: 0, height: 0, layout: legendLayout };
  const bottomLegendH = legendPos === "bottom" && legendMetrics.height > 0 ? legendMetrics.height + 10 : 0;

  const leftM = pad + measureYAxisMargin(yTicks, spec.yAxis, theme);
  const rightM = pad + 10;
  const topM = pad + chrome.topTitleH + (spec.yAxis?.unit ? theme.fontSize.unit + 10 : 6);
  const xAxisH = (spec.xAxis?.hideLabels ? 6 : 22) + (spec.xAxis?.label ? 20 : 0);
  const bottomM = pad + xAxisH + bottomLegendH + chrome.bottomFooterH;
  const H = spec.height ?? Math.round(topM + 150 + bottomM);
  const plot: PlotRect = {
    x: leftM,
    y: topM,
    w: Math.max(90, W - leftM - rightM),
    h: Math.max(70, H - topM - bottomM),
  };

  const xScale = scaleLinear(xDom, [plot.x, plot.x + plot.w]);
  const yScale = scaleLinear(yDom, [plot.y + plot.h, plot.y]);
  const body: SvgChild[] = [];

  body.push(
    ...renderAnnotationsUnder(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xToPx: (x) => xScale(Number(x)),
      yToPx: (y) => yScale(y),
      theme,
      defs,
    }),
  );

  const yRendered = renderNumericYAxis({ scale: yScale, ticks: yTicks, axis: spec.yAxis, side: "left", plot, frame, theme, defs });
  const xAxisForRender = frame === "box" && spec.xAxis?.arrow ? { ...spec.xAxis, label: undefined } : spec.xAxis;
  const xRendered = renderNumericXAxis({ scale: xScale, ticks: xTicks, axis: xAxisForRender, plot, frame, theme, defs });
  body.push(el("g", { class: "kc-grid" }, [...yRendered.grid, ...xRendered.grid]));

  // Draw area polygons + crisp top boundary lines + optional highlighted point markers
  const areaNodes: SvgElement[] = [];
  const markerNodes: SvgElement[] = [];

  bands.forEach((band, si) => {
    const s = normalized[si];
    if (band.length < 2) return;
    const topPath = band.map((p, i) => `${i === 0 ? "M" : "L"} ${n(xScale(p.x))} ${n(yScale(p.y1))}`).join(" ");
    const botRev = [...band].reverse().map((p) => `L ${n(xScale(p.x))} ${n(yScale(p.y0))}`).join(" ");
    if (s.fill || isStacked) {
      areaNodes.push(
        el("path", {
          d: `${topPath} ${botRev} Z`,
          fill: resolveFill(s.fill ?? DEFAULT_BAR_FILLS[si % DEFAULT_BAR_FILLS.length], defs, theme, si),
          stroke: "none",
        }),
      );
    }
    areaNodes.push(
      el("path", {
        d: topPath,
        fill: "none",
        stroke: theme.ink,
        "stroke-width": s.strokeWidth ?? theme.stroke.dataLine,
        "stroke-dasharray": lineDashArray(s.lineStyle),
      }),
    );
    if (s.markers) {
      for (const mk of s.markers) {
        const mx = xScale(mk.x);
        const my = yScale(mk.y);
        markerNodes.push(el("circle", { cx: mx, cy: my, r: 3.4, fill: theme.ink }));
        if (mk.label) {
          const [dx, dy] = mk.labelOffset ?? [0, 16];
          markerNodes.push(richText(mk.label, { x: mx + dx, y: my + dy, anchor: "middle", size: theme.fontSize.dataLabel, theme, halo: true }));
        }
      }
    }
  });
  body.push(el("g", { class: "kc-areas" }, areaNodes));
  if (markerNodes.length > 0) body.push(el("g", { class: "kc-area-markers" }, markerNodes));

  const border = renderPlotBorder(plot, frame, theme);
  if (border) body.push(border);
  body.push(el("g", { class: "kc-axes" }, [...yRendered.axis, ...xRendered.axis]));

  // Optional right-aligned label + arrow (e.g. "시간 →" when xAxis.arrow === true on boxed frame)
  if (frame === "box" && spec.xAxis?.arrow && spec.xAxis.label) {
    const arrowId = registerArrowMarker(defs, theme);
    const ay = plot.y + plot.h + 18;
    body.push(
      richText(spec.xAxis.label, { x: plot.x + plot.w - 30, y: ay, anchor: "end", size: theme.fontSize.axisLabel, voice: spec.xAxis.labelVoice ?? "gothic", theme }),
      el("line", { x1: plot.x + plot.w - 25, y1: ay, x2: plot.x + plot.w - 2, y2: ay, stroke: theme.ink, "stroke-width": 1.0, "marker-end": `url(#${arrowId})` }),
    );
  }

  body.push(
    ...renderAnnotationsOver(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xToPx: (x) => xScale(Number(x)),
      yToPx: (y) => yScale(y),
      theme,
      defs,
    }),
  );

  if (legendPos !== "none" && legendItems.length > 0) {
    let lx: number;
    let ly: number;
    if (legendPos === "bottom") {
      lx = plot.x + (plot.w - legendMetrics.width) / 2;
      ly = plot.y + plot.h + xAxisH + 2;
    } else if (legendPos === "top") {
      lx = plot.x + (plot.w - legendMetrics.width) / 2;
      ly = pad + chrome.topTitleH + 2;
    } else if (legendPos === "right") {
      lx = plot.x + plot.w + 10;
      ly = plot.y + 4;
    } else {
      const c = insideLegendCoords(legendPos, plot, legendMetrics, spec.legend?.inset ?? 6);
      lx = c.x;
      ly = c.y;
    }
    const leg = renderLegendBox({ items: legendItems, x: lx, y: ly, layout: legendLayout, framed: spec.legend?.framed, theme, defs });
    if (leg) body.push(leg);
  }

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
