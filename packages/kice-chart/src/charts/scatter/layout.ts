/**
 * Full layout computation for `kice-scatter`, shared by zero-dependency `renderKiceScatter`
 * and animated interactive `<KiceScatterChart>`.
 */

import { renderAnnotationsOver, renderAnnotationsUnder } from "../../core/annotations";
import { buildKiceChromeNodes, renderPlotBorder, type PlotRect } from "../../core/frame";
import { computeLegendBoxLayout, insideLegendCoords, renderBubbleSizeLegend, type LegendBoxLayout } from "../../core/legend";
import {
  DEFAULT_MARKER_SHAPES,
  lineDashArray,
  registerArrowMarker,
  renderMarker,
  resolveFill,
  type KiceLineStyle,
  type KiceMarkerShape,
} from "../../core/patterns";
import { DefsRegistry, el, type SvgChild, type SvgElement } from "../../core/svg";
import { formatKiceNumber, renderCircledJamo, richText, stripMarkup } from "../../core/text";
import { resolveKiceTheme, type KiceFontVoice, type KiceTheme } from "../../core/theme";
import type { KiceLegendItem, KiceScatterSpec } from "../../spec/types";
import { buildScatterAxes } from "./axes";
import { compileScatterTrajectory, type CompiledScatterTrajectory } from "./paths";

export interface KiceScatterPointLayout {
  key: string;
  si: number;
  pi: number;
  interactive: boolean;
  dataX: number;
  dataY: number;
  size: number | undefined;
  px: number;
  py: number;
  radius: number;
  shape: KiceMarkerShape;
  fill: string | undefined;
  stroke: string;
  strokeWidth: number;
  arcOffset: number;
  label: string;
  richLabel: string;
  labelVoice: KiceFontVoice | undefined;
  seriesLabel: string;
  seriesRichLabel: string;
  formattedX: string;
  richX: string;
  formattedY: string;
  richY: string;
  formattedSize: string | undefined;
  markerNode: SvgElement | null;
  labelNodes: SvgElement[];
}

export interface KiceScatterSeriesLayout {
  si: number;
  key: string;
  label: string;
  richLabel: string;
  interactive: boolean;
  connect: boolean;
  strokeColor: string;
  strokeWidth: number;
  lineStyle: KiceLineStyle;
  dashArray: string | undefined;
  arrowId: string | null;
  trajectory: CompiledScatterTrajectory | null;
  points: KiceScatterPointLayout[];
}

export interface KiceScatterLayout {
  spec: KiceScatterSpec;
  theme: KiceTheme;
  width: number;
  height: number;
  plot: PlotRect;
  xAxisY: number;
  yAxisX: number;
  xAxisTitle: string;
  yAxisTitle: string;
  sizeTitle: string;
  series: KiceScatterSeriesLayout[];
  interactivePoints: KiceScatterPointLayout[];
  sizeLegendNode: SvgElement | null;
  legend: LegendBoxLayout | null;
  defsNodes: SvgElement[];
  headerNodes: SvgChild[];
  underlayNodes: SvgChild[];
  overlayNodes: SvgChild[];
  footerNodes: SvgChild[];
}

function normalizeRich(s: string): string {
  return s.replace(/[\t\n]+/g, " ").replace(/\s+/g, " ").trim();
}

function cleanPlain(s: string): string {
  return stripMarkup(normalizeRich(s));
}

function normalizeUnit(unit?: string): string {
  if (!unit) return "";
  const t = normalizeRich(unit);
  const m = /^\((.+)\)$/.exec(t);
  return m ? m[1].trim() : t;
}

function findSym(val: number, map: readonly { value: number; rich: string }[]): string | null {
  for (const item of map) {
    if (Math.abs(item.value - val) <= 1e-6) return item.rich;
  }
  return null;
}

export function computeKiceScatterLayout(spec: KiceScatterSpec, defs = new DefsRegistry(), embedded = false): KiceScatterLayout {
  const theme = resolveKiceTheme(spec.theme);
  const frame = spec.frame ?? "box";
  const pad = spec.padding ?? 8;

  const allPts = spec.series.flatMap((s) => s.points);
  const allSizes = allPts.map((p) => p.size).filter((v): v is number => v !== undefined && Number.isFinite(v));
  const hasSizes = allSizes.length > 0;

  // Area-proportional circle radius mapping (r ∝ sqrt(size))
  const [rMin, rMax] = spec.sizeRange ?? [6, 17];
  const sizeMax = Math.max(...allSizes, ...(spec.sizeLegend?.values ?? []), 1);
  const sizeMin = Math.min(...allSizes, ...(spec.sizeLegend?.values ?? []), 0);
  const radiusOf = (v: number): number => {
    if (sizeMax <= 0) return rMin;
    if (sizeMin >= 0 && sizeMax > 0) {
      return Math.max(3.5, Math.sqrt(Math.max(0, v) / sizeMax) * rMax);
    }
    const t = (v - sizeMin) / (sizeMax - sizeMin || 1);
    return rMin + Math.sqrt(Math.max(0, t)) * (rMax - rMin);
  };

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
        strokeColor: s.strokeColor,
      }));

  const ax = buildScatterAxes(spec, theme, defs, legendItems, radiusOf);
  const { width: W, height: H, plot, xScale, yScale, xAxisY, yAxisX } = ax;
  const xToPx = (x: number | string) => xScale(Number(x));
  const yToPx = (y: number) => yScale(y);

  // Build symbolic tick maps (from axis ticks + droplines) for crisp KICE tooltips
  const xSymMap: { value: number; rich: string }[] = [];
  const ySymMap: { value: number; rich: string }[] = [];
  for (const t of spec.xAxis?.ticks ?? []) {
    if (typeof t === "object") xSymMap.push({ value: t.value, rich: normalizeRich(t.label) });
  }
  for (const t of spec.yAxis?.ticks ?? []) {
    if (typeof t === "object") ySymMap.push({ value: t.value, rich: normalizeRich(t.label) });
  }
  for (const ann of spec.annotations ?? []) {
    if (ann.kind === "dropline") {
      if (ann.xLabel && typeof ann.x === "number") xSymMap.push({ value: ann.x, rich: normalizeRich(ann.xLabel) });
      if (ann.yLabel) ySymMap.push({ value: ann.y, rich: normalizeRich(ann.yLabel) });
    }
  }

  const xUnitRich = normalizeUnit(spec.xAxis?.unit);
  const yUnitRich = normalizeUnit(spec.yAxis?.unit);
  const fmtCoord = (val: number, symMap: { value: number; rich: string }[], unitRich: string) => {
    const sym = findSym(val, symMap);
    if (sym) return { rich: sym, plain: cleanPlain(sym) };
    const rounded = Math.abs(val) >= 100 ? Math.round(val * 10) / 10 : Math.round(val * 100) / 100;
    const num = formatKiceNumber(rounded);
    const rich = unitRich ? `${num} ${unitRich}` : num;
    return { rich, plain: cleanPlain(rich) };
  };

  const underlayNodes: SvgChild[] = [
    ...renderAnnotationsUnder(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xAxisY,
      yAxisX,
      xToPx,
      yToPx,
      theme,
      defs,
    }),
    el("g", { class: "kc-grid" }, ax.gridNodes),
  ];

  const seriesLayouts: KiceScatterSeriesLayout[] = [];
  const interactivePoints: KiceScatterPointLayout[] = [];

  spec.series.forEach((s, si) => {
    const mapped = s.points
      .map((pt, pi) => ({ pt, pi, px: xScale(pt.x), py: yScale(pt.y) }))
      .filter((m) => Number.isFinite(m.px) && Number.isFinite(m.py));

    const strokeColor = s.strokeColor ?? theme.ink;
    const strokeWidth = s.strokeWidth ?? theme.stroke.dataLine;
    const lineStyle: KiceLineStyle = s.lineStyle ?? "solid";
    const dashArray = lineDashArray(lineStyle);
    const arrowId = s.connect && s.connectArrows ? registerArrowMarker(defs, { ...theme, ink: strokeColor }, strokeColor === theme.ink ? "path-arrow" : `path-arrow-${si}`) : null;
    const trajectory = s.connect && mapped.length > 1 ? compileScatterTrajectory(mapped, { closed: s.closed, arrows: s.connectArrows }) : null;

    const defaultMarker = s.marker ?? (hasSizes ? "circle-open" : DEFAULT_MARKER_SHAPES[si % DEFAULT_MARKER_SHAPES.length]);
    const defaultR = s.markerRadius ?? 3.5;
    const seriesInteractive = s.interactive !== false;
    const seriesRichLabel = s.label ? normalizeRich(s.label) : "";
    const seriesLabel = cleanPlain(seriesRichLabel);

    const points: KiceScatterPointLayout[] = mapped.map(({ pt, pi, px, py }, idx) => {
      const r = pt.size !== undefined ? radiusOf(pt.size) : defaultR;
      const shape = pt.marker ?? defaultMarker;
      const fillSpec = pt.fill ?? s.fill;
      const resolvedFill = fillSpec ? resolveFill(fillSpec, defs, theme, si) : shape === "circle-open" ? "none" : undefined;
      const sw = pt.size !== undefined ? 1.2 : 1.1;
      const markerNode = renderMarker(shape, px, py, r, theme, {
        fill: resolvedFill,
        stroke: strokeColor,
        strokeWidth: sw,
      });

      const labelNodes: SvgElement[] = [];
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
        const badge = renderCircledJamo(pt.label, lx, ly, theme.fontSize.dataLabel, theme, true);
        if (badge) {
          labelNodes.push(badge);
        } else {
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

      const xFmt = fmtCoord(pt.x, xSymMap, xUnitRich);
      const yFmt = fmtCoord(pt.y, ySymMap, yUnitRich);
      const richLabel = pt.label ? normalizeRich(pt.label) : seriesRichLabel || `점 ${pi + 1}`;
      const pointLayout: KiceScatterPointLayout = {
        key: `pt:${si}:${pi}:${cleanPlain(pt.label ?? "")}`,
        si,
        pi,
        interactive: seriesInteractive,
        dataX: pt.x,
        dataY: pt.y,
        size: pt.size,
        px,
        py,
        radius: r,
        shape,
        fill: resolvedFill,
        stroke: strokeColor,
        strokeWidth: sw,
        arcOffset: trajectory ? (trajectory.pointOffsets[idx] ?? 0) : idx,
        label: cleanPlain(richLabel),
        richLabel,
        labelVoice: pt.voice,
        seriesLabel,
        seriesRichLabel,
        formattedX: xFmt.plain,
        richX: xFmt.rich,
        formattedY: yFmt.plain,
        richY: yFmt.rich,
        formattedSize: pt.size !== undefined ? formatKiceNumber(pt.size) : undefined,
        markerNode,
        labelNodes,
      };
      if (seriesInteractive) interactivePoints.push(pointLayout);
      return pointLayout;
    });

    seriesLayouts.push({
      si,
      key: `sc-${si}-${seriesLabel || si}`,
      label: seriesLabel,
      richLabel: seriesRichLabel,
      interactive: seriesInteractive,
      connect: Boolean(s.connect),
      strokeColor,
      strokeWidth,
      lineStyle,
      dashArray,
      arrowId,
      trajectory,
      points,
    });
  });

  const overlayNodes: SvgChild[] = [];
  const border = renderPlotBorder(plot, frame, theme);
  if (border) overlayNodes.push(border);
  overlayNodes.push(el("g", { class: "kc-axes" }, ax.axisNodes));
  overlayNodes.push(
    ...renderAnnotationsOver(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xAxisY,
      yAxisX,
      xToPx,
      yToPx,
      theme,
      defs,
    }),
  );

  let sizeLegendNode: SvgElement | null = null;
  if (spec.sizeLegend) {
    const pos = spec.sizeLegend.position ?? "right";
    const tmp = renderBubbleSizeLegend({ spec: spec.sizeLegend, radiusOf, x: 0, y: 0, theme });
    const sx = pos === "right" ? plot.x + plot.w + 10 : plot.x + plot.w - tmp.width - 8;
    const sy = pos === "bottom-right" ? plot.y + plot.h - tmp.height - 8 : plot.y + (pos === "right" ? 0 : 8);
    sizeLegendNode = renderBubbleSizeLegend({ spec: spec.sizeLegend, radiusOf, x: sx, y: sy, theme }).node;
  }

  let legend: LegendBoxLayout | null = null;
  if (ax.legendPos !== "none" && legendItems.length > 0) {
    let lx: number;
    let ly: number;
    if (spec.legend?.origin) {
      [lx, ly] = spec.legend.origin;
    } else if (ax.legendPos === "bottom") {
      lx = plot.x + (plot.w - ax.legendMetrics.width) / 2;
      ly = plot.y + plot.h + ax.bottomAxisH + 2;
    } else if (ax.legendPos === "top") {
      lx = plot.x + (plot.w - ax.legendMetrics.width) / 2;
      ly = pad + ax.topTitleH + 2;
    } else if (ax.legendPos === "right") {
      lx = plot.x + plot.w + 10;
      ly = plot.y + 4;
    } else {
      const c = insideLegendCoords(ax.legendPos, plot, ax.legendMetrics, spec.legend?.inset ?? 6);
      lx = c.x;
      ly = c.y;
    }
    legend = computeLegendBoxLayout({
      items: legendItems,
      x: lx,
      y: ly,
      layout: ax.legendLayout,
      framed: spec.legend?.framed,
      columns: spec.legend?.columns,
      swatchSize: spec.legend?.swatchSize,
      rowHeight: spec.legend?.rowHeight,
      swatchStyle: spec.legend?.swatchStyle,
      voice: spec.legend?.voice,
      padX: spec.legend?.padX,
      padY: spec.legend?.padY,
      theme,
      defs,
    });
  }

  const { header: headerNodes, footer: footerNodes } = buildKiceChromeNodes({
    width: W,
    height: H,
    spec,
    theme,
    embedded,
  });
  const defsNodes = (defs.toElement()?.children ?? []) as SvgElement[];

  return {
    spec,
    theme,
    width: W,
    height: H,
    plot,
    xAxisY,
    yAxisX,
    xAxisTitle: spec.xAxis?.label ? normalizeRich(spec.xAxis.label) : "X",
    yAxisTitle: spec.yAxis?.label ? normalizeRich(spec.yAxis.label) : "Y",
    sizeTitle: spec.sizeLegend?.title ? normalizeRich(spec.sizeLegend.title) : "크기",
    series: seriesLayouts,
    interactivePoints,
    sizeLegendNode,
    legend,
    defsNodes,
    headerNodes,
    underlayNodes,
    overlayNodes,
    footerNodes,
  };
}
