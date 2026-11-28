/**
 * Axis, scale, bounded-grid, and boxed directional indicator helpers for `kice-line`.
 */

import {
  measureChrome,
  measureYAxisMargin,
  renderCategoryXAxis,
  renderNumericXAxis,
  renderNumericYAxis,
  resolveTicks,
  type PlotRect,
  type ResolvedTick,
} from "../../core/frame";
import { measureLegendBox, type LegendBoxMetrics } from "../../core/legend";
import { registerArrowMarker } from "../../core/patterns";
import { extent, niceDomain, scaleBand, scaleLinear, scaleLog, type BandScale, type LinearScale } from "../../core/scale";
import { crisp, el, type DefsRegistry, type SvgElement } from "../../core/svg";
import { measureText, richText, verticalStackText } from "../../core/text";
import type { KiceTheme } from "../../core/theme";
import type { KiceBoxAxisIndicators, KiceFrameStyle, KiceLegendItem, KiceLegendPosition, KiceLineSpec, KiceXYPoint } from "../../spec/types";
import { seriesRawPoints } from "./geometry";

export interface LineAxisSetup {
  width: number;
  height: number;
  plot: PlotRect;
  xDom: [number, number];
  x2Dom: [number, number] | null;
  yDom: [number, number];
  y2Dom: [number, number] | null;
  xTicks: ResolvedTick[];
  x2Ticks: ResolvedTick[];
  yTicks: ResolvedTick[];
  y2Ticks: ResolvedTick[];
  xScale: LinearScale;
  x2Scale: LinearScale | null;
  yScale: LinearScale;
  y2Scale: LinearScale | null;
  catScale: BandScale | null;
  xAxisY: number;
  yAxisX: number;
  crossZeroY: number | undefined;
  crossZeroX: number | undefined;
  xToPx: (x: number | string, axis?: "x" | "x2") => number | undefined;
  yToPx: (y: number, axis?: "y" | "y2") => number;
  legendPos: KiceLegendPosition;
  legendLayout: "row" | "column";
  legendMetrics: LegendBoxMetrics;
  bottomAxisH: number;
  topTitleH: number;
  gridNodes: SvgElement[];
  axisNodes: SvgElement[];
}

function collectRawCoords(spec: KiceLineSpec): { x1s: number[]; x2s: number[]; y1s: number[]; y2s: number[] } {
  const x1s: number[] = [];
  const x2s: number[] = [];
  const y1s: number[] = [];
  const y2s: number[] = [];
  for (const s of spec.series) {
    const targetX = s.xAxis === "x2" ? x2s : x1s;
    const targetY = s.axis === "y2" ? y2s : y1s;
    for (const raw of seriesRawPoints(s)) {
      if (raw === null) continue;
      const pt: KiceXYPoint = Array.isArray(raw) ? { x: raw[0], y: raw[1] } : raw;
      if (Number.isFinite(pt.x)) targetX.push(pt.x);
      if (Number.isFinite(pt.y)) targetY.push(pt.y);
    }
  }
  return { x1s, x2s, y1s, y2s };
}

function renderAxisIndicators(
  ind: KiceBoxAxisIndicators | undefined,
  plot: PlotRect,
  theme: KiceTheme,
  defs: DefsRegistry,
): SvgElement[] {
  if (!ind) return [];
  const out: SvgElement[] = [];

  if (ind.topCorners) {
    const [leftLbl, rightLbl] = ind.topCorners;
    const ty = plot.y - theme.fontSize.axisLabel * 0.72;
    if (leftLbl) {
      out.push(richText(leftLbl, { x: plot.x, y: ty, anchor: "middle", size: theme.fontSize.axisLabel, theme }));
    }
    if (rightLbl) {
      out.push(richText(rightLbl, { x: plot.x + plot.w, y: ty, anchor: "middle", size: theme.fontSize.axisLabel, theme }));
    }
  }

  if (ind.left) {
    const fs = theme.fontSize.axisLabel - 0.5;
    const x = plot.x - Math.max(15, fs * 0.95);
    const arrowId = registerArrowMarker(defs, theme, "ind-arrow", 0.85);
    const arrowLen = 28;
    const chars = [...ind.left.label.replace(/\s+/g, "")];
    const textH = chars.length * fs * 1.05;
    if (ind.left.direction === "down") {
      // Label near top-left, arrow pointing downward below it (e.g. 연령 ↓)
      const labelCenterY = plot.y + Math.min(plot.h * 0.28, textH / 2 + 8);
      out.push(
        verticalStackText(ind.left.label, {
          x,
          cy: labelCenterY,
          size: fs,
          voice: ind.left.voice ?? "gothic",
          theme,
        }),
      );
      const y1 = labelCenterY + textH / 2 + 6;
      const y2 = Math.min(plot.y + plot.h - 4, y1 + arrowLen);
      out.push(
        el("line", {
          x1: crisp(x),
          y1: crisp(y1),
          x2: crisp(x),
          y2: crisp(y2),
          stroke: theme.ink,
          "stroke-width": theme.stroke.axis,
          "marker-end": `url(#${arrowId})`,
        }),
      );
    } else {
      // Arrow pointing upward above vertical label (e.g. ↑ 연령)
      const midY = plot.y + plot.h / 2;
      const labelCenterY = midY + 12;
      out.push(
        verticalStackText(ind.left.label, {
          x,
          cy: labelCenterY,
          size: fs,
          voice: ind.left.voice ?? "gothic",
          theme,
        }),
      );
      const y1 = labelCenterY - textH / 2 - 4;
      const y2 = Math.max(plot.y + 4, y1 - arrowLen);
      out.push(
        el("line", {
          x1: crisp(x),
          y1: crisp(y1),
          x2: crisp(x),
          y2: crisp(y2),
          stroke: theme.ink,
          "stroke-width": theme.stroke.axis,
          "marker-end": `url(#${arrowId})`,
        }),
      );
    }
  }

  if (ind.bottom) {
    const fs = theme.fontSize.axisLabel - 0.5;
    const y = plot.y + plot.h + fs * 0.95 + 4;
    const arrowId = registerArrowMarker(defs, theme, "ind-arrow", 0.85);
    const lblW = measureText(ind.bottom.label, fs);
    const arrowLen = 22;
    if (ind.bottom.direction === "right") {
      const endX = plot.x + plot.w;
      const arrowStart = endX - arrowLen;
      const lblX = arrowStart - 5;
      out.push(
        richText(ind.bottom.label, {
          x: lblX,
          y,
          anchor: "end",
          size: fs,
          voice: ind.bottom.voice ?? "gothic",
          theme,
        }),
        el("line", {
          x1: crisp(arrowStart),
          y1: crisp(y),
          x2: crisp(endX),
          y2: crisp(y),
          stroke: theme.ink,
          "stroke-width": theme.stroke.axis,
          "marker-end": `url(#${arrowId})`,
        }),
      );
    } else {
      const startX = plot.x;
      const arrowEnd = startX + arrowLen;
      out.push(
        el("line", {
          x1: crisp(arrowEnd),
          y1: crisp(y),
          x2: crisp(startX),
          y2: crisp(y),
          stroke: theme.ink,
          "stroke-width": theme.stroke.axis,
          "marker-end": `url(#${arrowId})`,
        }),
        richText(ind.bottom.label, {
          x: arrowEnd + 5 + lblW / 2,
          y,
          anchor: "middle",
          size: fs,
          voice: ind.bottom.voice ?? "gothic",
          theme,
        }),
      );
    }
  }

  return out;
}

export function buildLineAxes(
  spec: KiceLineSpec,
  theme: KiceTheme,
  defs: DefsRegistry,
  legendItems: KiceLegendItem[],
): LineAxisSetup {
  const frame: KiceFrameStyle = spec.frame ?? "box";
  const pad = spec.padding ?? 8;
  const W = spec.width ?? 360;
  const chrome = measureChrome(spec, theme);
  const { x1s, x2s, y1s, y2s } = collectRawCoords(spec);
  const hasX2 = Boolean(spec.x2Axis) || x2s.length > 0;
  const hasY2 = Boolean(spec.y2Axis) || y2s.length > 0;

  const xDomBase: [number, number] =
    spec.xAxis?.domain ?? niceDomain(...extent(x1s.length ? x1s : [0, 1]), 5, { zero: spec.xAxis?.zero ?? false, step: spec.xAxis?.step });
  const xDom: [number, number] = spec.xAxis?.reverse ? [xDomBase[1], xDomBase[0]] : xDomBase;
  const x2DomBase: [number, number] | null = hasX2
    ? (spec.x2Axis?.domain ?? niceDomain(...extent(x2s.length ? x2s : [0, 1]), 5, { zero: spec.x2Axis?.zero ?? false, step: spec.x2Axis?.step }))
    : null;
  const x2Dom: [number, number] | null = x2DomBase ? (spec.x2Axis?.reverse ? [x2DomBase[1], x2DomBase[0]] : x2DomBase) : null;

  const yDomBase: [number, number] =
    spec.yAxis?.domain ?? niceDomain(...extent(y1s.length ? y1s : [0, 1]), 5, { zero: spec.yAxis?.zero ?? false, step: spec.yAxis?.step });
  const yDom: [number, number] = spec.yAxis?.reverse ? [yDomBase[1], yDomBase[0]] : yDomBase;
  const y2DomBase: [number, number] | null = hasY2
    ? (spec.y2Axis?.domain ?? niceDomain(...extent(y2s.length ? y2s : [0, 1]), 5, { zero: spec.y2Axis?.zero ?? false, step: spec.y2Axis?.step }))
    : null;
  const y2Dom: [number, number] | null = y2DomBase ? (spec.y2Axis?.reverse ? [y2DomBase[1], y2DomBase[0]] : y2DomBase) : null;

  const yScaleDummy = spec.yAxis?.scale === "log" ? scaleLog(yDom, [100, 0]) : scaleLinear(yDom, [100, 0]);
  const yTicks = resolveTicks(yScaleDummy, spec.yAxis, 5);
  const y2ScaleDummy = y2Dom ? (spec.y2Axis?.scale === "log" ? scaleLog(y2Dom, [100, 0]) : scaleLinear(y2Dom, [100, 0])) : null;
  const y2Ticks = y2ScaleDummy ? resolveTicks(y2ScaleDummy, spec.y2Axis, 5) : [];
  const xScaleDummy = spec.xAxis?.scale === "log" ? scaleLog(xDom, [0, 100]) : scaleLinear(xDom, [0, 100]);
  const xTicks = resolveTicks(xScaleDummy, spec.xAxis, 5);
  const x2ScaleDummy = x2Dom ? (spec.x2Axis?.scale === "log" ? scaleLog(x2Dom, [0, 100]) : scaleLinear(x2Dom, [0, 100])) : null;
  const x2Ticks = x2ScaleDummy ? resolveTicks(x2ScaleDummy, spec.x2Axis, 5) : [];

  const hasDirectLabels = spec.series.some((s) => Boolean(s.directLabel));
  const defaultLegendPos: KiceLegendPosition = hasDirectLabels || spec.series.length <= 1 ? "none" : "bottom-right";
  const legendPos: KiceLegendPosition = spec.legend?.position ?? (spec.legend?.origin ? "top-left" : defaultLegendPos);
  const legendLayout = spec.legend?.layout ?? (legendPos === "bottom" || legendPos === "top" ? "row" : "column");
  const legendSizing = {
    padX: spec.legend?.padX,
    padY: spec.legend?.padY,
    columns: spec.legend?.columns,
    swatchSize: spec.legend?.swatchSize,
    rowHeight: spec.legend?.rowHeight,
  };
  const legendMetrics =
    legendPos !== "none" ? measureLegendBox(legendItems, legendLayout, theme, spec.legend?.swatchStyle, legendSizing) : { width: 0, height: 0, layout: legendLayout };
  const bottomLegendH = !spec.legend?.origin && legendPos === "bottom" && legendMetrics.height > 0 ? legendMetrics.height + 10 : 0;
  const topLegendH = !spec.legend?.origin && legendPos === "top" && legendMetrics.height > 0 ? legendMetrics.height + 10 : 0;

  const isTopX = spec.xAxis?.position === "top";
  const isCrossZeroX = Boolean(spec.xAxis?.crossZero);
  const isCrossZeroY = Boolean(spec.yAxis?.crossZero);
  const indicatorLeftW = spec.axisIndicators?.left ? Math.max(24, theme.fontSize.axisLabel + 12) : 0;
  const hasTopSpan = Boolean(spec.annotations?.some((a) => a.kind === "span" && a.y === undefined && (a.position ?? "top") === "top"));
  const hasTopEvent = Boolean(spec.annotations?.some((a) => a.kind === "event" && a.position === "top"));
  const hasBottomEvent = Boolean(spec.annotations?.some((a) => a.kind === "event" && (a.position ?? "bottom") === "bottom"));
  const indicatorTopH = Math.max(
    spec.axisIndicators?.topCorners ? theme.fontSize.axisLabel + 8 : 0,
    hasTopSpan ? theme.fontSize.dataLabel + 18 : 0,
    hasTopEvent ? theme.fontSize.tick + 22 : 0,
  );
  const indicatorBottomH = Math.max(
    spec.axisIndicators?.bottom ? theme.fontSize.axisLabel + 14 : 0,
    hasBottomEvent ? theme.fontSize.tick * 2 + 22 : 0,
  );

  const leftM = pad + Math.max(indicatorLeftW, isCrossZeroY ? 16 : measureYAxisMargin(yTicks, spec.yAxis, theme));
  const directLabelPad = hasDirectLabels
    ? Math.max(...spec.series.filter((s) => s.directLabel).map((s) => measureText(s.label, theme.fontSize.dataLabel) + 12), 18)
    : 0;
  const rightUnitPad = spec.xAxis?.unit ? measureText(spec.xAxis.unit, theme.fontSize.unit) + 12 : 0;
  const hasRightSpan = Boolean(spec.annotations?.some((a) => a.kind === "span" && a.orientation === "vertical" && a.x === undefined && (a.position ?? "right") === "right"));
  const rightY2Pad = y2Dom ? measureYAxisMargin(y2Ticks, spec.y2Axis, theme) : 0;
  const rightLegendPad = !spec.legend?.origin && legendPos === "right" ? legendMetrics.width + 12 : 0;
  const rightSpanPad = hasRightSpan ? Math.max(34, theme.fontSize.dataLabel * 1.8) : 0;
  const rightM = pad + Math.max(frame === "axes" ? 20 : 12, directLabelPad, rightUnitPad, rightY2Pad + rightLegendPad, rightSpanPad);

  const x2Position = spec.x2Axis?.position ?? (isTopX ? "bottom" : "top");
  const hasTopX = isTopX || (hasX2 && x2Position === "top");
  const topXSpec = isTopX ? spec.xAxis : hasX2 && x2Position === "top" ? spec.x2Axis : undefined;
  const bottomXSpec = !isTopX ? spec.xAxis : hasX2 && x2Position === "bottom" ? spec.x2Axis : undefined;

  const topAxisH = Math.max(
    indicatorTopH,
    hasTopX
      ? (topXSpec?.hideLabels ? 8 : Math.max(22, theme.fontSize.tick * 1.25)) + (topXSpec?.label ? Math.max(20, theme.fontSize.axisLabel * 1.2) : 0)
      : spec.yAxis?.unit || (spec.yAxis?.label && spec.yAxis.verticalStack === false)
        ? spec.yAxis?.unit && spec.yAxis?.label && spec.yAxis.verticalStack === false
          ? 36
          : 22
        : frame === "axes"
          ? 18
          : 8,
  );
  const topM = pad + chrome.topTitleH + topLegendH + topAxisH;

  const bottomXTicks = !isTopX ? xTicks : x2Ticks;
  const hasVisibleXTicks = Boolean(bottomXSpec) && !bottomXSpec?.hideLabels && bottomXTicks.some((t) => Boolean(t.label));
  const tickBandH = bottomXSpec?.hideLabels ? 8 : Math.max(22, theme.fontSize.tick * 1.25);
  const labelBandH = bottomXSpec?.label
    ? frame === "axes" && (!hasVisibleXTicks || measureText(bottomXSpec.label, theme.fontSize.axisLabel) <= Math.max(36, theme.fontSize.axisLabel * 2.25))
      ? Math.max(6, theme.fontSize.axisLabel * 0.35)
      : Math.max(20, theme.fontSize.axisLabel * 1.2)
    : 0;
  const bottomAxisH = Math.max(
    indicatorBottomH,
    !bottomXSpec || isCrossZeroX ? Math.max(12, spec.yAxis?.arrowStart || (frame === "axes" && spec.yAxis?.reverse) ? 20 : 12) : tickBandH + labelBandH,
  );
  const bottomM = pad + bottomAxisH + bottomLegendH + chrome.bottomFooterH;

  const H = spec.height ?? Math.round((spec.plotRect ? spec.plotRect.y + spec.plotRect.h : topM + 200) + bottomM);
  const plot: PlotRect = spec.plotRect ?? {
    x: leftM,
    y: topM,
    w: Math.max(80, W - leftM - rightM),
    h: Math.max(80, H - topM - bottomM),
  };

  const catScale = spec.categories ? scaleBand(spec.categories, [plot.x, plot.x + plot.w], 0.2, 0.25) : null;
  const xScale = spec.xAxis?.scale === "log" ? scaleLog(xDom, [plot.x, plot.x + plot.w]) : scaleLinear(xDom, [plot.x, plot.x + plot.w]);
  const x2Scale = x2Dom ? (spec.x2Axis?.scale === "log" ? scaleLog(x2Dom, [plot.x, plot.x + plot.w]) : scaleLinear(x2Dom, [plot.x, plot.x + plot.w])) : null;
  const yScale = spec.yAxis?.scale === "log" ? scaleLog(yDom, [plot.y + plot.h, plot.y]) : scaleLinear(yDom, [plot.y + plot.h, plot.y]);
  const y2Scale = y2Dom ? (spec.y2Axis?.scale === "log" ? scaleLog(y2Dom, [plot.y + plot.h, plot.y]) : scaleLinear(y2Dom, [plot.y + plot.h, plot.y])) : null;
  const crossZeroY = isCrossZeroX ? yScale(0) : undefined;
  const crossZeroX = isCrossZeroY ? xScale(0) : undefined;
  const xAxisY = crossZeroY ?? (isTopX ? plot.y : plot.y + plot.h);
  const yAxisX = crossZeroX ?? plot.x;

  const xToPx = (x: number | string, axis?: "x" | "x2"): number | undefined => {
    if (axis === "x2" && x2Scale) return x2Scale(Number(x));
    if (catScale) {
      return typeof x === "string" ? catScale.center(x) : catScale.center(spec.categories![x] ?? "");
    }
    return xScale(Number(x));
  };
  const yToPx = (y: number, axis?: "y" | "y2") => (axis === "y2" && y2Scale ? y2Scale(y) : yScale(y));

  // Resolve bounded grid pixel ranges when `gridBounds` is specified
  let gridRangeX: [number, number] | undefined;
  let gridRangeY: [number, number] | undefined;
  if (spec.gridBounds) {
    const gx0 = spec.gridBounds.xMin !== undefined ? xScale(spec.gridBounds.xMin) : plot.x;
    const gx1 = spec.gridBounds.xMax !== undefined ? xScale(spec.gridBounds.xMax) : plot.x + plot.w;
    gridRangeX = [Math.min(gx0, gx1), Math.max(gx0, gx1)];
    const gy0 = spec.gridBounds.yMax !== undefined ? yScale(spec.gridBounds.yMax) : plot.y;
    const gy1 = spec.gridBounds.yMin !== undefined ? yScale(spec.gridBounds.yMin) : plot.y + plot.h;
    gridRangeY = [Math.min(gy0, gy1), Math.max(gy0, gy1)];
  }

  const yRendered = renderNumericYAxis({
    scale: yScale,
    ticks: yTicks,
    axis: spec.yAxis,
    side: "left",
    plot,
    frame,
    theme,
    defs,
    gridRange: gridRangeX,
    xAxisY: crossZeroY,
    axisXOverride: crossZeroX,
  });
  const y2Rendered = y2Scale
    ? renderNumericYAxis({
        scale: y2Scale,
        ticks: y2Ticks,
        axis: spec.y2Axis,
        side: "right",
        plot,
        frame,
        theme,
        defs,
        gridRange: gridRangeX,
        xAxisY: crossZeroY,
      })
    : { grid: [], axis: [] };
  const xRendered = catScale
    ? { grid: [], axis: renderCategoryXAxis({ scale: catScale, axis: spec.xAxis, plot, frame, theme, defs }) }
    : renderNumericXAxis({
        scale: xScale,
        ticks: xTicks,
        axis: spec.xAxis,
        plot,
        frame,
        theme,
        defs,
        axisYOverride: crossZeroY,
        originX: crossZeroX,
        gridRange: gridRangeY,
      });
  const x2Rendered = x2Scale
    ? renderNumericXAxis({
        scale: x2Scale,
        ticks: x2Ticks,
        axis: { ...spec.x2Axis, position: x2Position },
        plot,
        frame,
        theme,
        defs,
        gridRange: gridRangeY,
      })
    : { grid: [], axis: [] };

  const indicatorNodes = renderAxisIndicators(spec.axisIndicators, plot, theme, defs);

  return {
    width: W,
    height: H,
    plot,
    xDom,
    x2Dom,
    yDom,
    y2Dom,
    xTicks,
    x2Ticks,
    yTicks,
    y2Ticks,
    xScale,
    x2Scale,
    yScale,
    y2Scale,
    catScale,
    xAxisY,
    yAxisX,
    crossZeroY,
    crossZeroX,
    xToPx,
    yToPx,
    legendPos,
    legendLayout,
    legendMetrics,
    bottomAxisH,
    topTitleH: chrome.topTitleH,
    gridNodes: [...yRendered.grid, ...y2Rendered.grid, ...xRendered.grid, ...x2Rendered.grid],
    axisNodes: [...yRendered.axis, ...y2Rendered.axis, ...xRendered.axis, ...x2Rendered.axis, ...indicatorNodes],
  };
}
