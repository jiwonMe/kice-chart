/**
 * kice-line: Multi-series Line / Function Curve / Step / Vertical Depth Profile
 * Covers KICE references:
 * - 시계열·계열 비교선 (196), 두 변수의 함수·관계 곡선 (147), 파형·주기 곡선 (65),
 *   구간별 직선·운동 그래프 (49), 계단형 상태 변화 (39), 고도·수심별 연직 분포선 (27)
 */

import { renderAnnotationsOver, renderAnnotationsUnder } from "../core/annotations";
import {
  buildKiceDocument,
  measureChrome,
  measureYAxisMargin,
  renderCategoryXAxis,
  renderNumericXAxis,
  renderNumericYAxis,
  renderPlotBorder,
  resolveTicks,
  type PlotRect,
} from "../core/frame";
import { insideLegendCoords, measureLegendBox, renderLegendBox } from "../core/legend";
import { DEFAULT_LINE_STYLES, lineDashArray, registerArrowMarker, renderMarker, resolveFill } from "../core/patterns";
import { extent, niceDomain, scaleBand, scaleLinear, scaleLog } from "../core/scale";
import { DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { measureText, richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceLegendItem, KiceLineSeries, KiceLineSpec, KiceXYPoint } from "../spec/types";
import type { RenderChartResult } from "./combo";

function normalizePoints(pts: KiceLineSeries["points"]): KiceXYPoint[] {
  return pts.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : p));
}

/** Monotone cubic Hermite spline path (Fritsch-Carlson) — zero-dep smooth curve without overshoot */
function monotonePath(pts: readonly { x: number; y: number }[]): string {
  const len = pts.length;
  if (len === 0) return "";
  if (len === 1) return `M ${n(pts[0].x)} ${n(pts[0].y)}`;
  if (len === 2) return `M ${n(pts[0].x)} ${n(pts[0].y)} L ${n(pts[1].x)} ${n(pts[1].y)}`;

  // Check if x is strictly increasing (typical function curve); otherwise fall back to Catmull-Rom smooth
  const monoX = pts.every((p, i) => i === 0 || p.x > pts[i - 1].x);
  if (!monoX) {
    // Centripetal Catmull-Rom -> cubic Bezier (handles depth profiles where y increases monotonically)
    const parts = [`M ${n(pts[0].x)} ${n(pts[0].y)}`];
    for (let i = 0; i < len - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(len - 1, i + 2)];
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      parts.push(`C ${n(c1x)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(p2.x)} ${n(p2.y)}`);
    }
    return parts.join(" ");
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < len - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x);
    dy.push(pts[i + 1].y - pts[i].y);
    m.push(dy[i] / (dx[i] || 1));
  }
  const tangents = new Array<number>(len);
  tangents[0] = m[0];
  tangents[len - 1] = m[len - 2];
  for (let i = 1; i < len - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
    }
  }

  const parts = [`M ${n(pts[0].x)} ${n(pts[0].y)}`];
  for (let i = 0; i < len - 1; i++) {
    const h = dx[i] / 3;
    const c1x = pts[i].x + h;
    const c1y = pts[i].y + tangents[i] * h;
    const c2x = pts[i + 1].x - h;
    const c2y = pts[i + 1].y - tangents[i + 1] * h;
    parts.push(`C ${n(c1x)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(pts[i + 1].x)} ${n(pts[i + 1].y)}`);
  }
  return parts.join(" ");
}

function buildCurvePath(pts: readonly { x: number; y: number }[], curve: KiceLineSeries["curve"]): string {
  if (pts.length === 0) return "";
  if (curve === "smooth") return monotonePath(pts);
  if (curve === "step-after") {
    const out = [`M ${n(pts[0].x)} ${n(pts[0].y)}`];
    for (let i = 1; i < pts.length; i++) {
      out.push(`H ${n(pts[i].x)} V ${n(pts[i].y)}`);
    }
    return out.join(" ");
  }
  if (curve === "step-before") {
    const out = [`M ${n(pts[0].x)} ${n(pts[0].y)}`];
    for (let i = 1; i < pts.length; i++) {
      out.push(`V ${n(pts[i].y)} H ${n(pts[i].x)}`);
    }
    return out.join(" ");
  }
  return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${n(p.x)} ${n(p.y)}`).join(" ");
}

export function renderKiceLine(spec: KiceLineSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const frame = spec.frame ?? "box";
  const pad = spec.padding ?? 8;
  const W = spec.width ?? 360;
  const chrome = measureChrome(spec, theme);
  const normalized = spec.series.map((s) => ({ ...s, pts: normalizePoints(s.points) }));

  const allX = normalized.flatMap((s) => s.pts.map((p) => p.x));
  const allY = normalized.flatMap((s) => s.pts.map((p) => p.y));

  const xDomBase: [number, number] = spec.xAxis?.domain ?? niceDomain(...extent(allX), 5, { zero: spec.xAxis?.zero ?? false, step: spec.xAxis?.step });
  const xDom: [number, number] = spec.xAxis?.reverse ? [xDomBase[1], xDomBase[0]] : xDomBase;
  const yDomBase: [number, number] = spec.yAxis?.domain ?? niceDomain(...extent(allY), 5, { zero: spec.yAxis?.zero ?? false, step: spec.yAxis?.step });
  const yDom: [number, number] = spec.yAxis?.reverse ? [yDomBase[1], yDomBase[0]] : yDomBase;

  const yScaleDummy = spec.yAxis?.scale === "log" ? scaleLog(yDom, [100, 0]) : scaleLinear(yDom, [100, 0]);
  const yTicks = resolveTicks(yScaleDummy, spec.yAxis, 5);
  const xScaleDummy = spec.xAxis?.scale === "log" ? scaleLog(xDom, [0, 100]) : scaleLinear(xDom, [0, 100]);
  const xTicks = resolveTicks(xScaleDummy, spec.xAxis, 5);

  const hasDirectLabels = normalized.some((s) => s.directLabel);
  const defaultLegendPos = hasDirectLabels || spec.series.length <= 1 ? "none" : "bottom-right";
  const legendPos = spec.legend?.position ?? defaultLegendPos;
  const legendItems: KiceLegendItem[] =
    spec.legend?.items ??
    spec.series.map((s, i) => ({
      label: s.label,
      kind: "line" as const,
      lineStyle: s.lineStyle ?? DEFAULT_LINE_STYLES[i % DEFAULT_LINE_STYLES.length],
      marker: s.marker ?? "none",
      strokeWidth: s.strokeWidth,
    }));
  const legendLayout = spec.legend?.layout ?? (legendPos === "bottom" || legendPos === "top" ? "row" : "column");
  const legendPad = { padX: spec.legend?.padX, padY: spec.legend?.padY };
  const legendMetrics = legendPos !== "none" ? measureLegendBox(legendItems, legendLayout, theme, spec.legend?.swatchStyle, legendPad) : { width: 0, height: 0, layout: legendLayout };
  const bottomLegendH = legendPos === "bottom" && legendMetrics.height > 0 ? legendMetrics.height + 10 : 0;

  const isTopX = spec.xAxis?.position === "top";
  const isCrossZeroX = Boolean(spec.xAxis?.crossZero);
  const leftM = pad + measureYAxisMargin(yTicks, spec.yAxis, theme);
  const directLabelPad = hasDirectLabels ? Math.max(...normalized.filter((s) => s.directLabel).map((s) => measureText(s.label, theme.fontSize.dataLabel) + 12), 18) : 0;
  const rightUnitPad = spec.xAxis?.unit ? measureText(spec.xAxis.unit, theme.fontSize.unit) + 12 : 0;
  const rightM = pad + Math.max(frame === "axes" ? 20 : 12, directLabelPad, rightUnitPad);

  const topAxisH = isTopX ? (spec.xAxis?.hideLabels ? 8 : 22) + (spec.xAxis?.label ? 20 : 0) : spec.yAxis?.unit || (spec.yAxis?.label && spec.yAxis.verticalStack === false) ? (spec.yAxis?.unit && spec.yAxis?.label && spec.yAxis.verticalStack === false ? 36 : 22) : frame === "axes" ? 18 : 8;
  const topM = pad + chrome.topTitleH + topAxisH;

  const bottomAxisH = isTopX || isCrossZeroX ? 12 : (spec.xAxis?.hideLabels ? 8 : 22) + (spec.xAxis?.label ? 20 : 0);
  const bottomM = pad + bottomAxisH + bottomLegendH + chrome.bottomFooterH;

  const H = spec.height ?? Math.round(topM + 200 + bottomM);
  const plot: PlotRect = {
    x: leftM,
    y: topM,
    w: Math.max(80, W - leftM - rightM),
    h: Math.max(80, H - topM - bottomM),
  };

  const catScale = spec.categories ? scaleBand(spec.categories, [plot.x, plot.x + plot.w], 0.2, 0.25) : null;
  const xScale = spec.xAxis?.scale === "log" ? scaleLog(xDom, [plot.x, plot.x + plot.w]) : scaleLinear(xDom, [plot.x, plot.x + plot.w]);
  const yScale = spec.yAxis?.scale === "log" ? scaleLog(yDom, [plot.y + plot.h, plot.y]) : scaleLinear(yDom, [plot.y + plot.h, plot.y]);
  const crossZeroY = isCrossZeroX ? yScale(0) : undefined;

  const xToPx = (x: number | string): number | undefined => {
    if (catScale) {
      return typeof x === "string" ? catScale.center(x) : catScale.center(spec.categories![x] ?? "");
    }
    return xScale(Number(x));
  };
  const yToPx = (y: number) => yScale(y);

  const body: SvgChild[] = [];

  body.push(
    ...renderAnnotationsUnder(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xToPx,
      yToPx,
      theme,
      defs,
    }),
  );

  // Grid & axes
  const yRendered = renderNumericYAxis({ scale: yScale, ticks: yTicks, axis: spec.yAxis, side: "left", plot, frame, theme, defs });
  const xRendered = catScale
    ? { grid: [], axis: renderCategoryXAxis({ scale: catScale, axis: spec.xAxis, plot, frame, theme, defs }) }
    : renderNumericXAxis({ scale: xScale, ticks: xTicks, axis: spec.xAxis, plot, frame, theme, defs, axisYOverride: crossZeroY });

  body.push(el("g", { class: "kc-grid" }, [...yRendered.grid, ...xRendered.grid]));

  // Optional areas under curves
  const areaNodes: SvgElement[] = [];
  const lineNodes: SvgElement[] = [];
  const directLabels: SvgElement[] = [];

  normalized.forEach((s, si) => {
    const pts = s.pts
      .map((p) => ({ x: xToPx(p.x) ?? NaN, y: yToPx(p.y), label: p.label }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (pts.length === 0) return;

    const strokeColor = s.strokeColor ?? theme.ink;
    const sw = s.strokeWidth ?? theme.stroke.dataLine;
    const dash = lineDashArray(s.lineStyle ?? DEFAULT_LINE_STYLES[si % DEFAULT_LINE_STYLES.length]);
    const endArrowId = s.arrowEnd ? registerArrowMarker(defs, { ...theme, ink: strokeColor }, strokeColor === theme.ink ? "arrow" : `arrow-${strokeColor.replace(/[^a-zA-Z0-9]/g, "")}`) : null;

    if (s.curve === "step-open" && pts.length > 1) {
      // Discontinuous step plateaus: solid horizontal segments + dashed vertical jumps
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        lineNodes.push(
          el("line", {
            x1: a.x,
            y1: a.y,
            x2: b.x,
            y2: a.y,
            stroke: strokeColor,
            "stroke-width": sw,
            "stroke-dasharray": dash,
          }),
        );
        if (Math.abs(b.y - a.y) > 0.5) {
          lineNodes.push(
            el("line", {
              x1: b.x,
              y1: a.y,
              x2: b.x,
              y2: b.y,
              stroke: theme.ink,
              "stroke-width": theme.stroke.dropLine,
              "stroke-dasharray": theme.gridDash,
            }),
          );
        }
      }
    } else {
      const pathD = buildCurvePath(pts, s.curve);

      if (s.areaFill && pts.length > 1) {
        const baseY = plot.y + plot.h;
        const areaD = `${pathD} L ${n(pts[pts.length - 1].x)} ${n(baseY)} L ${n(pts[0].x)} ${n(baseY)} Z`;
        areaNodes.push(
          el("path", {
            d: areaD,
            fill: resolveFill(s.areaFill, defs, theme, si),
            opacity: s.areaOpacity ?? 0.85,
            stroke: "none",
          }),
        );
      }

      if (pts.length > 1) {
        lineNodes.push(
          el("path", {
            d: pathD,
            fill: "none",
            stroke: strokeColor,
            "stroke-width": sw,
            "stroke-dasharray": dash,
            "stroke-linejoin": "round",
            "stroke-linecap": "round",
            "marker-end": endArrowId ? `url(#${endArrowId})` : undefined,
          }),
        );
      }
    }

    if (s.milestones?.length) {
      for (const ms of s.milestones) {
        const mx = xToPx(ms.x);
        const my = yToPx(ms.y);
        if (mx === undefined || !Number.isFinite(my)) continue;
        const mk = renderMarker(ms.marker ?? "circle", mx, my, 3.2, theme);
        if (mk) lineNodes.push(mk);
        if (ms.label) {
          const [dx, dy] = ms.labelOffset ?? [10, 0];
          directLabels.push(
            richText(ms.label, {
              x: mx + dx,
              y: my + dy,
              anchor: dx > 4 ? "start" : dx < -4 ? "end" : "middle",
              size: theme.fontSize.dataLabel,
              voice: ms.voice,
              theme,
              halo: true,
            }),
          );
        }
      }
    }

    if (s.marker && s.marker !== "none") {
      const r = s.markerRadius ?? 3;
      for (const pt of pts) {
        const mk = renderMarker(s.marker, pt.x, pt.y, r, theme);
        if (mk) lineNodes.push(mk);
      }
    }

    if (s.directLabel) {
      const target = s.directLabel === "start" ? pts[0] : pts[pts.length - 1];
      directLabels.push(
        richText(s.label, {
          x: target.x + (s.directLabel === "start" ? -6 : 6),
          y: target.y,
          anchor: s.directLabel === "start" ? "end" : "start",
          baseline: "central",
          size: theme.fontSize.dataLabel + 1.5,
          theme,
        }),
      );
    }
  });

  if (areaNodes.length > 0) body.push(el("g", { class: "kc-areas" }, areaNodes));
  body.push(el("g", { class: "kc-lines" }, lineNodes));
  if (directLabels.length > 0) body.push(el("g", { class: "kc-direct-labels" }, directLabels));

  const border = renderPlotBorder(plot, frame, theme);
  if (border) body.push(border);
  body.push(el("g", { class: "kc-axes" }, [...yRendered.axis, ...xRendered.axis]));

  body.push(
    ...renderAnnotationsOver(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xToPx,
      yToPx,
      theme,
      defs,
    }),
  );

  if (legendPos !== "none" && legendItems.length > 0) {
    let lx: number;
    let ly: number;
    if (legendPos === "bottom") {
      lx = plot.x + (plot.w - legendMetrics.width) / 2;
      ly = plot.y + plot.h + bottomAxisH + 2;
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
    const leg = renderLegendBox({
      items: legendItems,
      x: lx,
      y: ly,
      layout: legendLayout,
      framed: spec.legend?.framed,
      swatchStyle: spec.legend?.swatchStyle,
      voice: spec.legend?.voice,
      padX: spec.legend?.padX,
      padY: spec.legend?.padY,
      theme,
      defs,
    });
    if (leg) body.push(leg);
  }

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
