/**
 * kice-scatter: Scatter Plot + Bubble Size Scatter + Trajectory / Cycle Path
 * Covers KICE references:
 * - 산점도·좌표 표지 (96), 두 변수 좌표의 변화 경로 (9), 상태 경로·순환선 (16), 크기 기호 산점도 (3)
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
import { insideLegendCoords, measureLegendBox, renderBubbleSizeLegend, renderLegendBox } from "../core/legend";
import { DEFAULT_MARKER_SHAPES, lineDashArray, registerArrowMarker, renderMarker, resolveFill } from "../core/patterns";
import { extent, niceDomain, scaleLinear, scaleLog } from "../core/scale";
import { DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { measureText, richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceLegendItem, KiceScatterSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKiceScatter(spec: KiceScatterSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const frame = spec.frame ?? "box";
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);

  const allPts = spec.series.flatMap((s) => s.points);
  const allX = allPts.map((p) => p.x);
  const allY = allPts.map((p) => p.y);
  const allSizes = allPts.map((p) => p.size).filter((v): v is number => v !== undefined && Number.isFinite(v));
  const hasSizes = allSizes.length > 0;

  // Area-proportional circle radius mapping (r ∝ sqrt(size))
  const [rMin, rMax] = spec.sizeRange ?? [6, 17];
  const sizeMax = Math.max(...allSizes, ...(spec.sizeLegend?.values ?? []), 1);
  const sizeMin = Math.min(...allSizes, ...(spec.sizeLegend?.values ?? []), 0);
  const radiusOf = (v: number): number => {
    if (sizeMax <= 0) return rMin;
    if (sizeMin >= 0 && sizeMax > 0) {
      // Pure area scaling r = sqrt(v / sizeMax) * rMax, clamped to >= 3.5
      return Math.max(3.5, Math.sqrt(Math.max(0, v) / sizeMax) * rMax);
    }
    const t = (v - sizeMin) / (sizeMax - sizeMin || 1);
    return rMin + Math.sqrt(Math.max(0, t)) * (rMax - rMin);
  };

  const xDomBase: [number, number] = spec.xAxis?.domain ?? niceDomain(...extent(allX), 5, { zero: spec.xAxis?.zero ?? false, step: spec.xAxis?.step });
  const xDom: [number, number] = spec.xAxis?.reverse ? [xDomBase[1], xDomBase[0]] : xDomBase;
  const yDomBase: [number, number] = spec.yAxis?.domain ?? niceDomain(...extent(allY), 5, { zero: spec.yAxis?.zero ?? false, step: spec.yAxis?.step });
  const yDom: [number, number] = spec.yAxis?.reverse ? [yDomBase[1], yDomBase[0]] : yDomBase;

  const yTicks = resolveTicks(spec.yAxis?.scale === "log" ? scaleLog(yDom, [100, 0]) : scaleLinear(yDom, [100, 0]), spec.yAxis, 5);
  const xTicks = resolveTicks(spec.xAxis?.scale === "log" ? scaleLog(xDom, [0, 100]) : scaleLinear(xDom, [0, 100]), spec.xAxis, 5);

  const hasRightSizeLegend = Boolean(spec.sizeLegend && (spec.sizeLegend.position ?? "right") === "right");
  const sizeLegendPreview = hasRightSizeLegend
    ? renderBubbleSizeLegend({ spec: spec.sizeLegend!, radiusOf, x: 0, y: 0, theme })
    : null;

  const defaultLegendPos = spec.series.length > 1 && spec.series.some((s) => s.label) ? "top-right" : "none";
  const legendPos = spec.legend?.position ?? defaultLegendPos;
  const legendItems: KiceLegendItem[] =
    spec.legend?.items ??
    spec.series
      .filter((s) => s.label)
      .map((s, i) => ({
        label: s.label!,
        kind: (s.connect ? "line" : "marker") as "line" | "marker",
        marker: s.marker ?? DEFAULT_MARKER_SHAPES[i % DEFAULT_MARKER_SHAPES.length],
        lineStyle: s.lineStyle,
        fill: s.fill,
      }));
  const legendLayout = spec.legend?.layout ?? (legendPos === "bottom" || legendPos === "top" ? "row" : "column");
  const legendPad = { padX: spec.legend?.padX, padY: spec.legend?.padY };
  const legendMetrics = legendPos !== "none" ? measureLegendBox(legendItems, legendLayout, theme, spec.legend?.swatchStyle, legendPad) : { width: 0, height: 0, layout: legendLayout };
  const bottomLegendH = legendPos === "bottom" && legendMetrics.height > 0 ? legendMetrics.height + 10 : 0;

  const W = spec.width ?? (hasRightSizeLegend ? 410 : 340);
  const leftM = pad + measureYAxisMargin(yTicks, spec.yAxis, theme);
  const xUnitW = spec.xAxis?.unit ? measureText(spec.xAxis.unit, theme.fontSize.unit) + 12 : 12;
  const rightM = pad + Math.max(xUnitW, sizeLegendPreview ? sizeLegendPreview.width + 16 : 12);
  const topM = pad + chrome.topTitleH + (spec.yAxis?.unit ? theme.fontSize.unit + 12 : 8);
  const bottomAxisH = (spec.xAxis?.hideLabels ? 8 : 22) + (spec.xAxis?.label ? 20 : 0);
  const bottomM = pad + bottomAxisH + bottomLegendH + chrome.bottomFooterH;

  const plotW = Math.max(90, W - leftM - rightM);
  const H = spec.height ?? Math.round(topM + Math.min(260, Math.max(170, plotW * 0.92)) + bottomM);
  const plot: PlotRect = {
    x: leftM,
    y: topM,
    w: plotW,
    h: Math.max(90, H - topM - bottomM),
  };

  const xScale = spec.xAxis?.scale === "log" ? scaleLog(xDom, [plot.x, plot.x + plot.w]) : scaleLinear(xDom, [plot.x, plot.x + plot.w]);
  const yScale = spec.yAxis?.scale === "log" ? scaleLog(yDom, [plot.y + plot.h, plot.y]) : scaleLinear(yDom, [plot.y + plot.h, plot.y]);
  const xToPx = (x: number | string) => xScale(Number(x));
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

  const yRendered = renderNumericYAxis({ scale: yScale, ticks: yTicks, axis: spec.yAxis, side: "left", plot, frame, theme, defs });
  const xRendered = renderNumericXAxis({ scale: xScale, ticks: xTicks, axis: spec.xAxis, plot, frame, theme, defs });
  body.push(el("g", { class: "kc-grid" }, [...yRendered.grid, ...xRendered.grid]));

  // Draw series paths & points
  const pathNodes: SvgElement[] = [];
  const pointNodes: SvgElement[] = [];
  const labelNodes: SvgElement[] = [];

  spec.series.forEach((s, si) => {
    const mapped = s.points
      .map((p) => ({ pt: p, px: xScale(p.x), py: yScale(p.y) }))
      .filter((m) => Number.isFinite(m.px) && Number.isFinite(m.py));

    if (s.connect && mapped.length > 1) {
      const segs = s.closed ? [...mapped, mapped[0]] : mapped;
      const arrowId = s.connectArrows ? registerArrowMarker(defs, theme, "path-arrow") : null;
      const dash = lineDashArray(s.lineStyle);

      for (let i = 0; i < segs.length - 1; i++) {
        const a = segs[i];
        const b = segs[i + 1];
        const bulge = a.pt.curveBulge ?? 0;

        if (Math.abs(bulge) > 0.2) {
          // Quadratic Bezier segment with perpendicular sag (for P–V thermodynamic isotherms/cycles)
          const dx = b.px - a.px;
          const dy = b.py - a.py;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const ctrlX = (a.px + b.px) / 2 + nx * bulge;
          const ctrlY = (a.py + b.py) / 2 + ny * bulge;

          if (arrowId) {
            // Split quadratic Bezier at t=0.5 using De Casteljau so midpoint arrowhead aligns with exact tangent!
            const q0x = (a.px + ctrlX) / 2;
            const q0y = (a.py + ctrlY) / 2;
            const q1x = (ctrlX + b.px) / 2;
            const q1y = (ctrlY + b.py) / 2;
            const midX = (q0x + q1x) / 2;
            const midY = (q0y + q1y) / 2;
            pathNodes.push(
              el("path", {
                d: `M ${n(a.px)} ${n(a.py)} Q ${n(q0x)} ${n(q0y)} ${n(midX)} ${n(midY)}`,
                fill: "none",
                stroke: theme.ink,
                "stroke-width": theme.stroke.dataLine,
                "stroke-dasharray": dash,
                "marker-end": `url(#${arrowId})`,
              }),
              el("path", {
                d: `M ${n(midX)} ${n(midY)} Q ${n(q1x)} ${n(q1y)} ${n(b.px)} ${n(b.py)}`,
                fill: "none",
                stroke: theme.ink,
                "stroke-width": theme.stroke.dataLine,
                "stroke-dasharray": dash,
              }),
            );
          } else {
            pathNodes.push(
              el("path", {
                d: `M ${n(a.px)} ${n(a.py)} Q ${n(ctrlX)} ${n(ctrlY)} ${n(b.px)} ${n(b.py)}`,
                fill: "none",
                stroke: theme.ink,
                "stroke-width": theme.stroke.dataLine,
                "stroke-dasharray": dash,
              }),
            );
          }
        } else if (arrowId) {
          const midX = (a.px + b.px) / 2;
          const midY = (a.py + b.py) / 2;
          pathNodes.push(
            el("path", {
              d: `M ${n(a.px)} ${n(a.py)} L ${n(midX)} ${n(midY)}`,
              fill: "none",
              stroke: theme.ink,
              "stroke-width": theme.stroke.dataLine,
              "stroke-dasharray": dash,
              "marker-end": `url(#${arrowId})`,
            }),
            el("path", {
              d: `M ${n(midX)} ${n(midY)} L ${n(b.px)} ${n(b.py)}`,
              fill: "none",
              stroke: theme.ink,
              "stroke-width": theme.stroke.dataLine,
              "stroke-dasharray": dash,
            }),
          );
        } else {
          pathNodes.push(
            el("path", {
              d: `M ${n(a.px)} ${n(a.py)} L ${n(b.px)} ${n(b.py)}`,
              fill: "none",
              stroke: theme.ink,
              "stroke-width": theme.stroke.dataLine,
              "stroke-dasharray": dash,
            }),
          );
        }
      }
    }

    const defaultMarker = s.marker ?? (hasSizes ? "circle-open" : DEFAULT_MARKER_SHAPES[si % DEFAULT_MARKER_SHAPES.length]);
    const defaultR = s.markerRadius ?? 3.5;

    for (const { pt, px, py } of mapped) {
      const r = pt.size !== undefined ? radiusOf(pt.size) : defaultR;
      const shape = pt.marker ?? defaultMarker;
      const fillSpec = pt.fill ?? s.fill;
      const resolvedFill = fillSpec ? resolveFill(fillSpec, defs, theme, si) : shape === "circle-open" ? "none" : undefined;

      const mk = renderMarker(shape, px, py, r, theme, {
        fill: resolvedFill,
        strokeWidth: pt.size !== undefined ? 1.2 : 1.1,
      });
      if (mk) pointNodes.push(mk);

      if (pt.label) {
        const [dx, dy] = pt.labelOffset ?? [r + 6, 0];
        const lx = px + dx;
        const ly = py + dy;
        if (pt.leader) {
          const dist = Math.hypot(dx, dy) || 1;
          const startPad = r + 2;
          const endPad = 8;
          if (dist > startPad + endPad) {
            labelNodes.push(
              el("line", {
                x1: px + (dx / dist) * startPad,
                y1: py + (dy / dist) * startPad,
                x2: lx - (dx / dist) * endPad,
                y2: ly - (dy / dist) * endPad,
                stroke: theme.ink,
                "stroke-width": theme.stroke.leader,
              }),
            );
          }
        }
        const anchor = dx > 4 ? "start" : dx < -4 ? "end" : "middle";
        const lines = pt.label.split("\n");
        const lh = theme.fontSize.dataLabel * 1.18;
        const y0 = ly - ((lines.length - 1) * lh) / 2;
        lines.forEach((line, li) => {
          labelNodes.push(
            richText(line, {
              x: lx,
              y: y0 + li * lh,
              anchor,
              baseline: "central",
              size: theme.fontSize.dataLabel,
              voice: pt.voice,
              theme,
              halo: true,
            }),
          );
        });
      }
    }
  });

  if (pathNodes.length > 0) body.push(el("g", { class: "kc-paths" }, pathNodes));
  body.push(el("g", { class: "kc-points" }, pointNodes));

  const border = renderPlotBorder(plot, frame, theme);
  if (border) body.push(border);
  body.push(el("g", { class: "kc-axes" }, [...yRendered.axis, ...xRendered.axis]));
  if (labelNodes.length > 0) body.push(el("g", { class: "kc-point-labels" }, labelNodes));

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

  // Nested bubble size legend
  if (spec.sizeLegend) {
    const pos = spec.sizeLegend.position ?? "right";
    const tmp = renderBubbleSizeLegend({ spec: spec.sizeLegend, radiusOf, x: 0, y: 0, theme });
    const sx = pos === "right" ? plot.x + plot.w + 10 : plot.x + plot.w - tmp.width - 8;
    const sy = pos === "bottom-right" ? plot.y + plot.h - tmp.height - 8 : plot.y + (pos === "right" ? 0 : 8);
    body.push(renderBubbleSizeLegend({ spec: spec.sizeLegend, radiusOf, x: sx, y: sy, theme }).node);
  }

  // Standard series legend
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
