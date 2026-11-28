/**
 * Axis, scale, bounded-grid, and dual-axis layout module for `kice-scatter`.
 */

import {
  measureChrome,
  measureYAxisMargin,
  renderNumericXAxis,
  renderNumericYAxis,
  resolveTicks,
  type PlotRect,
  type ResolvedTick,
} from "../../core/frame";
import { measureLegendBox, renderBubbleSizeLegend, type LegendBoxMetrics } from "../../core/legend";
import { extent, niceDomain, scaleLinear, scaleLog, type LinearScale } from "../../core/scale";
import type { DefsRegistry, SvgElement } from "../../core/svg";
import { measureText } from "../../core/text";
import type { KiceTheme } from "../../core/theme";
import type { KiceFrameStyle, KiceLegendItem, KiceLegendPosition, KiceScatterSpec } from "../../spec/types";

export interface ScatterAxisSetup {
  width: number;
  height: number;
  plot: PlotRect;
  xDom: [number, number];
  yDom: [number, number];
  y2Dom: [number, number] | null;
  xTicks: ResolvedTick[];
  yTicks: ResolvedTick[];
  y2Ticks: ResolvedTick[];
  xScale: LinearScale;
  yScale: LinearScale;
  y2Scale: LinearScale | null;
  xAxisY: number;
  yAxisX: number;
  crossZeroY: number | undefined;
  crossZeroX: number | undefined;
  legendPos: KiceLegendPosition;
  legendLayout: "row" | "column";
  legendMetrics: LegendBoxMetrics;
  bottomAxisH: number;
  topTitleH: number;
  gridNodes: SvgElement[];
  axisNodes: SvgElement[];
}

export function buildScatterAxes(
  spec: KiceScatterSpec,
  theme: KiceTheme,
  defs: DefsRegistry,
  legendItems: KiceLegendItem[],
  radiusOf: (v: number) => number,
): ScatterAxisSetup {
  const frame: KiceFrameStyle = spec.frame ?? "box";
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);

  const allPts = spec.series.flatMap((s) => s.points);
  const allX = allPts.map((p) => p.x).filter(Number.isFinite);
  const allY = allPts.map((p) => p.y).filter(Number.isFinite);

  const xDomBase: [number, number] =
    spec.xAxis?.domain ?? niceDomain(...extent(allX.length ? allX : [0, 1]), 5, { zero: spec.xAxis?.zero ?? false, step: spec.xAxis?.step });
  const xDom: [number, number] = spec.xAxis?.reverse ? [xDomBase[1], xDomBase[0]] : xDomBase;
  const yDomBase: [number, number] =
    spec.yAxis?.domain ?? niceDomain(...extent(allY.length ? allY : [0, 1]), 5, { zero: spec.yAxis?.zero ?? false, step: spec.yAxis?.step });
  const yDom: [number, number] = spec.yAxis?.reverse ? [yDomBase[1], yDomBase[0]] : yDomBase;
  const y2DomBase: [number, number] | null = spec.y2Axis
    ? (spec.y2Axis.domain ?? yDomBase)
    : null;
  const y2Dom: [number, number] | null = y2DomBase ? (spec.y2Axis?.reverse ? [y2DomBase[1], y2DomBase[0]] : y2DomBase) : null;

  const yTicks = resolveTicks(spec.yAxis?.scale === "log" ? scaleLog(yDom, [100, 0]) : scaleLinear(yDom, [100, 0]), spec.yAxis, 5);
  const y2Ticks = y2Dom
    ? resolveTicks(spec.y2Axis?.scale === "log" ? scaleLog(y2Dom, [100, 0]) : scaleLinear(y2Dom, [100, 0]), spec.y2Axis, 5)
    : [];
  const xTicks = resolveTicks(spec.xAxis?.scale === "log" ? scaleLog(xDom, [0, 100]) : scaleLinear(xDom, [0, 100]), spec.xAxis, 5);

  const hasRightSizeLegend = Boolean(spec.sizeLegend && (spec.sizeLegend.position ?? "right") === "right");
  const sizeLegendPreview = hasRightSizeLegend
    ? renderBubbleSizeLegend({ spec: spec.sizeLegend!, radiusOf, x: 0, y: 0, theme })
    : null;

  const defaultLegendPos: KiceLegendPosition = spec.series.length > 1 && spec.series.some((s) => s.label) ? "top-right" : "none";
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

  const isCrossZeroX = Boolean(spec.xAxis?.crossZero);
  const isCrossZeroY = Boolean(spec.yAxis?.crossZero);
  const hasTopEvent = Boolean(spec.annotations?.some((a) => a.kind === "event" && a.position === "top"));
  const hasTopSpan = Boolean(spec.annotations?.some((a) => a.kind === "span" && a.y === undefined && (a.position ?? "top") === "top"));
  const hasBottomEvent = Boolean(spec.annotations?.some((a) => a.kind === "event" && (a.position ?? "bottom") === "bottom"));

  const W = spec.width ?? (hasRightSizeLegend ? 410 : 340);
  const leftM = pad + (isCrossZeroY ? (spec.xAxis?.arrowStart ? 24 : 16) : measureYAxisMargin(yTicks, spec.yAxis, theme));
  const xUnitW = spec.xAxis?.unit ? measureText(spec.xAxis.unit, theme.fontSize.unit) + 12 : 12;
  const rightY2W = y2Dom ? measureYAxisMargin(y2Ticks, spec.y2Axis, theme) : 0;
  const rightLegendW = !spec.legend?.origin && legendPos === "right" ? legendMetrics.width + 12 : 0;
  const rightM = pad + Math.max(frame === "axes" ? 18 : 12, xUnitW, sizeLegendPreview ? sizeLegendPreview.width + 16 : 0, rightY2W + rightLegendW);

  const topEventH = Math.max(hasTopEvent ? theme.fontSize.tick + 22 : 0, hasTopSpan ? theme.fontSize.dataLabel + 18 : 0);
  const topM =
    pad +
    chrome.topTitleH +
    topLegendH +
    Math.max(topEventH, spec.yAxis?.unit ? theme.fontSize.unit + 12 : frame === "axes" ? 18 : 8);
  const hasVisibleXTicks = !spec.xAxis?.hideLabels && xTicks.some((t) => Boolean(t.label));
  const tickBandH = spec.xAxis?.hideLabels ? 8 : Math.max(22, theme.fontSize.tick * 1.25);
  const labelBandH = spec.xAxis?.label
    ? frame === "axes" && (!hasVisibleXTicks || measureText(spec.xAxis.label, theme.fontSize.axisLabel) <= Math.max(36, theme.fontSize.axisLabel * 2.25))
      ? Math.max(6, theme.fontSize.axisLabel * 0.35)
      : Math.max(20, theme.fontSize.axisLabel * 1.2)
    : 0;
  const bottomAxisH = Math.max(
    hasBottomEvent ? theme.fontSize.tick * 2 + 22 : 0,
    isCrossZeroX ? (spec.yAxis?.arrowStart ? 22 : 14) : tickBandH + labelBandH,
  );
  const bottomM = pad + bottomAxisH + bottomLegendH + chrome.bottomFooterH;

  const autoPlotW = Math.max(90, W - leftM - rightM);
  const H = spec.height ?? Math.round((spec.plotRect ? spec.plotRect.y + spec.plotRect.h : topM + Math.min(260, Math.max(170, autoPlotW * 0.92))) + bottomM);
  const plot: PlotRect = spec.plotRect ?? {
    x: leftM,
    y: topM,
    w: autoPlotW,
    h: Math.max(90, H - topM - bottomM),
  };

  const xScale = spec.xAxis?.scale === "log" ? scaleLog(xDom, [plot.x, plot.x + plot.w]) : scaleLinear(xDom, [plot.x, plot.x + plot.w]);
  const yScale = spec.yAxis?.scale === "log" ? scaleLog(yDom, [plot.y + plot.h, plot.y]) : scaleLinear(yDom, [plot.y + plot.h, plot.y]);
  const y2Scale = y2Dom ? (spec.y2Axis?.scale === "log" ? scaleLog(y2Dom, [plot.y + plot.h, plot.y]) : scaleLinear(y2Dom, [plot.y + plot.h, plot.y])) : null;
  const crossZeroY = isCrossZeroX ? yScale(0) : undefined;
  const crossZeroX = isCrossZeroY ? xScale(0) : undefined;
  const xAxisY = crossZeroY ?? plot.y + plot.h;
  const yAxisX = crossZeroX ?? plot.x;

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
  const xRendered = renderNumericXAxis({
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

  return {
    width: W,
    height: H,
    plot,
    xDom,
    yDom,
    y2Dom,
    xTicks,
    yTicks,
    y2Ticks,
    xScale,
    yScale,
    y2Scale,
    xAxisY,
    yAxisX,
    crossZeroY,
    crossZeroX,
    legendPos,
    legendLayout,
    legendMetrics,
    bottomAxisH,
    topTitleH: chrome.topTitleH,
    gridNodes: [...yRendered.grid, ...y2Rendered.grid, ...xRendered.grid],
    axisNodes: [...yRendered.axis, ...y2Rendered.axis, ...xRendered.axis],
  };
}
