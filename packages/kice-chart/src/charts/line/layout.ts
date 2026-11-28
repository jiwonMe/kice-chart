/**
 * Full layout computation for `kice-line`, shared by zero-dependency `renderKiceLine`
 * and animated interactive `<KiceLineChart>`.
 */

import { renderAnnotationsOver, renderAnnotationsUnder } from "../../core/annotations";
import { buildKiceChromeNodes, renderPlotBorder, type PlotRect } from "../../core/frame";
import { computeLegendBoxLayout, insideLegendCoords, type LegendBoxLayout } from "../../core/legend";
import {
  DEFAULT_LINE_STYLES,
  lineDashArray,
  registerArrowMarker,
  renderMarker,
  resolveFill,
  type KiceLineStyle,
  type KiceMarkerShape,
} from "../../core/patterns";
import { DefsRegistry, el, type SvgChild, type SvgElement } from "../../core/svg";
import { formatKiceNumber, richText, stripMarkup } from "../../core/text";
import { resolveKiceTheme, type KiceTheme } from "../../core/theme";
import type { KiceLegendItem, KiceLineSpec } from "../../spec/types";
import { buildLineAxes } from "./axes";
import {
  compileSeriesGeometry,
  resolveSeriesPoints,
  sampleSeriesAtDataX,
  sampleSeriesAtDataY,
  seriesRawPoints,
  waveKeyXs,
  type CompiledSeriesGeometry,
} from "./geometry";

export interface KiceLineTimedMarker {
  /** Cumulative arc offset along the series where this marker sits */
  arcOffset: number;
  node: SvgElement;
}

export interface KiceLineSeriesLayout {
  si: number;
  key: string;
  axis: "y" | "y2";
  xAxis: "x" | "x2";
  isStepOpen: boolean;
  label: string;
  richLabel: string;
  strokeColor: string;
  strokeWidth: number;
  lineStyle: KiceLineStyle;
  dashArray: string | undefined;
  lineJoin: "miter" | "round" | "bevel";
  marker: KiceMarkerShape;
  markerRadius: number;
  arrowEndId: string | null;
  areaFill: string | null;
  areaOpacity: number;
  geometry: CompiledSeriesGeometry;
  areaLabelNodes: SvgElement[];
  markerNodes: SvgElement[];
  timedMarkers: KiceLineTimedMarker[];
  milestoneNodes: SvgElement[];
  directLabelNodes: SvgElement[];
}

export interface KiceLineStopEntry {
  si: number;
  seriesLabel: string;
  seriesRichLabel: string;
  dataY: number;
  px: number;
  py: number;
  formattedY: string;
  richY: string;
  strokeColor: string;
  lineStyle: KiceLineStyle;
  marker: KiceMarkerShape;
}

export interface KiceLineStop {
  index: number;
  key: string;
  dataX: number;
  px: number;
  py: number;
  formattedX: string;
  richX: string;
  entries: KiceLineStopEntry[];
}

export interface KiceLineLayout {
  spec: KiceLineSpec;
  theme: KiceTheme;
  width: number;
  height: number;
  plot: PlotRect;
  hoverAxis: "x" | "y";
  xAxisY: number;
  xUnit: string;
  yUnit: string;
  xUnitRich: string;
  yUnitRich: string;
  series: KiceLineSeriesLayout[];
  stops: KiceLineStop[];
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

function findSymbolicLabel(val: number, map: readonly { value: number; rich: string }[]): string | null {
  for (const item of map) {
    if (Math.abs(item.value - val) <= 1e-6) return item.rich;
  }
  return null;
}

export function computeKiceLineLayout(spec: KiceLineSpec, defs = new DefsRegistry(), embedded = false): KiceLineLayout {
  const theme = resolveKiceTheme(spec.theme);
  const frame = spec.frame ?? "box";
  const pad = spec.padding ?? 8;

  const legendItems: KiceLegendItem[] =
    spec.legend?.items ??
    spec.series.map((s, i) => ({
      label: s.label,
      kind: "line" as const,
      lineStyle: s.lineStyle ?? DEFAULT_LINE_STYLES[i % DEFAULT_LINE_STYLES.length],
      marker: s.marker ?? "none",
      strokeWidth: s.strokeWidth,
      strokeColor: s.strokeColor,
    }));

  const ax = buildLineAxes(spec, theme, defs, legendItems);
  const { width: W, height: H, plot, xScale, x2Scale, yScale, y2Scale, xAxisY, yAxisX, xToPx, yToPx } = ax;
  const hoverAxis: "x" | "y" = spec.hoverAxis ?? (spec.yAxis?.reverse && spec.xAxis?.position === "top" ? "y" : "x");

  // Build symbolic tick maps (from axis ticks + dropline annotations) for accurate KICE tooltips
  const xSymMap: { value: number; rich: string }[] = [];
  const x2SymMap: { value: number; rich: string }[] = [];
  const ySymMap: { value: number; rich: string }[] = [];
  const y2SymMap: { value: number; rich: string }[] = [];

  for (const t of spec.xAxis?.ticks ?? []) {
    if (typeof t === "object") xSymMap.push({ value: t.value, rich: normalizeRich(t.label) });
  }
  for (const t of spec.x2Axis?.ticks ?? []) {
    if (typeof t === "object") x2SymMap.push({ value: t.value, rich: normalizeRich(t.label) });
  }
  for (const t of spec.yAxis?.ticks ?? []) {
    if (typeof t === "object") ySymMap.push({ value: t.value, rich: normalizeRich(t.label) });
  }
  for (const t of spec.y2Axis?.ticks ?? []) {
    if (typeof t === "object") y2SymMap.push({ value: t.value, rich: normalizeRich(t.label) });
  }
  for (const ann of spec.annotations ?? []) {
    if (ann.kind === "dropline") {
      if (ann.xLabel && typeof ann.x === "number") xSymMap.push({ value: ann.x, rich: normalizeRich(ann.xLabel) });
      if (ann.yLabel) (ann.axis === "y2" ? y2SymMap : ySymMap).push({ value: ann.y, rich: normalizeRich(ann.yLabel) });
    } else if (ann.kind === "event" && ann.label && typeof ann.x === "number") {
      xSymMap.push({ value: ann.x, rich: normalizeRich(ann.label) });
    }
  }
  if (spec.categories) {
    spec.categories.forEach((cat, i) => xSymMap.push({ value: i, rich: normalizeRich(cat) }));
  }

  const xUnitRich = normalizeUnit(spec.xAxis?.unit);
  const x2UnitRich = normalizeUnit(spec.x2Axis?.unit);
  const yUnitRich = normalizeUnit(spec.yAxis?.unit);
  const y2UnitRich = normalizeUnit(spec.y2Axis?.unit);
  const xUnit = stripMarkup(xUnitRich);
  const yUnit = stripMarkup(yUnitRich);

  const formatCoord = (val: number, symMap: { value: number; rich: string }[], unitRich: string): { rich: string; plain: string } => {
    const sym = findSymbolicLabel(val, symMap);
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

  // Compile all series geometry
  const seriesLayouts: KiceLineSeriesLayout[] = [];
  const stopCoords: number[] = [];

  spec.series.forEach((s, si) => {
    const axis: "y" | "y2" = s.axis === "y2" && y2Scale ? "y2" : "y";
    const xAxisKey: "x" | "x2" = s.xAxis === "x2" && x2Scale ? "x2" : "x";
    const rawPts = seriesRawPoints(s);
    const effectiveCurve = s.wave ? "smooth" : s.curve;
    const resolved = resolveSeriesPoints(rawPts, (x) => xToPx(x, xAxisKey), (y) => yToPx(y, axis));
    const areaBasePx = s.areaFill ? (s.areaBaseY !== undefined ? yToPx(s.areaBaseY, axis) : xAxisY) : null;
    const geometry = compileSeriesGeometry(resolved, effectiveCurve, areaBasePx);

    const strokeColor = s.strokeColor ?? theme.ink;
    const strokeWidth = s.strokeWidth ?? theme.stroke.dataLine;
    const lineStyle: KiceLineStyle = s.lineStyle ?? DEFAULT_LINE_STYLES[si % DEFAULT_LINE_STYLES.length];
    const dashArray = lineDashArray(lineStyle);
    const lineJoin = s.lineJoin ?? (s.curve === "smooth" || s.curve === "sigmoid" ? "round" : "miter");
    const marker: KiceMarkerShape = s.marker ?? "none";
    const markerRadius = s.markerRadius ?? 3;
    const arrowEndId = s.arrowEnd
      ? registerArrowMarker(defs, { ...theme, ink: strokeColor }, strokeColor === theme.ink ? "arrow" : `arrow-${strokeColor.replace(/[^a-zA-Z0-9]/g, "")}`)
      : null;
    const areaFill = s.areaFill ? resolveFill(s.areaFill, defs, theme, si) : null;
    const areaOpacity = s.areaOpacity ?? 0.85;

    const areaLabelNodes: SvgElement[] = [];
    if (s.areaLabel && geometry.runs.length > 0) {
      const targetRun = geometry.runs.find((r) => r.areaCenter) ?? geometry.runs[0];
      if (targetRun.areaCenter) {
        const [dx, dy] = s.areaLabelOffset ?? [0, 0];
        areaLabelNodes.push(
          richText(s.areaLabel, {
            x: targetRun.areaCenter.x + dx,
            y: targetRun.areaCenter.y + dy,
            anchor: "middle",
            size: theme.fontSize.dataLabel,
            theme,
          }),
        );
      }
    }

    const markerNodes: SvgElement[] = [];
    const timedMarkers: KiceLineTimedMarker[] = [];
    const directLabelNodes: SvgElement[] = [];

    if (s.wave && hoverAxis === "x") {
      stopCoords.push(...waveKeyXs(s.wave));
    }

    for (const run of geometry.runs) {
      let runArc = run.startOffset;
      run.points.forEach((pt, pi) => {
        if (pi > 0 && run.segments[pi - 1]) runArc += run.segments[pi - 1].length;
        if (!s.wave) stopCoords.push(hoverAxis === "y" ? pt.dataY : pt.dataX);
        const ptMarker = pt.marker ?? marker;
        if (ptMarker && ptMarker !== "none") {
          const mk = renderMarker(ptMarker, pt.x, pt.y, markerRadius, theme);
          if (mk) {
            markerNodes.push(mk);
            timedMarkers.push({ arcOffset: runArc, node: mk });
          }
        }
        if (pt.label) {
          const [dx, dy] = pt.labelOffset ?? [0, -11];
          directLabelNodes.push(
            richText(pt.label, {
              x: pt.x + dx,
              y: pt.y + dy,
              anchor: dx > 4 ? "start" : dx < -4 ? "end" : "middle",
              size: theme.fontSize.dataLabel,
              theme,
              halo: true,
            }),
          );
        }
      });
      // For discontinuous step plateaus, also add each plateau midpoint as a crisp hover target
      if (s.curve === "step-open" && run.points.length === 2 && hoverAxis === "x") {
        stopCoords.push((run.points[0].dataX + run.points[1].dataX) / 2);
      }
    }

    const milestoneNodes: SvgElement[] = [];
    if (s.milestones?.length) {
      for (const ms of s.milestones) {
        const mx = xToPx(ms.x, xAxisKey);
        const my = yToPx(ms.y, axis);
        if (mx === undefined || !Number.isFinite(my)) continue;
        stopCoords.push(hoverAxis === "y" ? ms.y : ms.x);
        const mk = renderMarker(ms.marker ?? "circle", mx, my, 3.2, theme);
        if (mk) milestoneNodes.push(mk);
        if (ms.label) {
          const [dx, dy] = ms.labelOffset ?? [10, 0];
          directLabelNodes.push(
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

    if (s.directLabel && geometry.runs.length > 0) {
      const firstRun = geometry.runs[0];
      const lastRun = geometry.runs[geometry.runs.length - 1];
      const target = s.directLabel === "start" ? firstRun.points[0] : lastRun.points[lastRun.points.length - 1];
      if (target) {
        const [dx, dy] = s.directLabelOffset ?? [s.directLabel === "start" ? -6 : 6, 0];
        directLabelNodes.push(
          richText(s.label, {
            x: target.x + dx,
            y: target.y + dy,
            anchor: s.directLabelAnchor ?? (s.directLabel === "start" ? "end" : "start"),
            baseline: "central",
            size: theme.fontSize.dataLabel + 1.5,
            voice: s.directLabelVoice,
            theme,
          }),
        );
      }
    }

    const richLabel = normalizeRich(s.label);
    seriesLayouts.push({
      si,
      key: `line-${si}-${cleanPlain(s.label) || si}`,
      axis,
      xAxis: xAxisKey,
      isStepOpen: s.curve === "step-open",
      label: cleanPlain(s.label),
      richLabel,
      strokeColor,
      strokeWidth,
      lineStyle,
      dashArray,
      lineJoin,
      marker,
      markerRadius,
      arrowEndId,
      areaFill,
      areaOpacity,
      geometry,
      areaLabelNodes,
      markerNodes,
      timedMarkers,
      milestoneNodes,
      directLabelNodes,
    });
  });

  // Include dropline / event / major axis tick positions as crisp inspection stops
  for (const ann of spec.annotations ?? []) {
    if (hoverAxis === "x" && (ann.kind === "dropline" || ann.kind === "event") && typeof ann.x === "number" && Number.isFinite(ann.x)) {
      stopCoords.push(ann.x);
    } else if (hoverAxis === "y" && ann.kind === "dropline" && Number.isFinite(ann.y)) {
      stopCoords.push(ann.y);
    }
  }
  if (hoverAxis === "y") {
    for (const t of ax.yTicks) stopCoords.push(t.value);
  }

  // Deduplicate sorted inspection stops
  stopCoords.sort((a, b) => a - b);
  const uniqueCoords: number[] = [];
  for (const cv of stopCoords) {
    if (uniqueCoords.length === 0 || Math.abs(cv - uniqueCoords[uniqueCoords.length - 1]) > 1e-5) {
      uniqueCoords.push(cv);
    }
  }

  const stops: KiceLineStop[] = [];
  if (hoverAxis === "y") {
    for (const dataY of uniqueCoords) {
      const py = yToPx(dataY);
      if (!Number.isFinite(py)) continue;
      const entries: KiceLineStopEntry[] = [];
      for (const sl of seriesLayouts) {
        const symMap = sl.xAxis === "x2" ? x2SymMap : xSymMap;
        const unitRich = sl.xAxis === "x2" ? x2UnitRich : xUnitRich;
        const xInv = sl.xAxis === "x2" && x2Scale ? (px: number) => x2Scale.invert(px) : (px: number) => xScale.invert(px);
        const sampled = sampleSeriesAtDataY(sl.geometry, dataY, xInv);
        if (!sampled) continue;
        const xFmt = formatCoord(sampled.dataX, symMap, unitRich);
        entries.push({
          si: sl.si,
          seriesLabel: sl.label,
          seriesRichLabel: sl.richLabel,
          dataY: sampled.dataX,
          px: sampled.x,
          py,
          formattedY: xFmt.plain,
          richY: xFmt.rich,
          strokeColor: sl.strokeColor,
          lineStyle: sl.lineStyle,
          marker: sl.marker,
        });
      }
      if (entries.length === 0) continue;
      const yFmt = formatCoord(dataY, ySymMap, yUnitRich);
      const maxPx = Math.max(...entries.map((e) => e.px));
      stops.push({
        index: stops.length,
        key: `y:${dataY}`,
        dataX: dataY,
        px: maxPx,
        py,
        formattedX: yFmt.plain,
        richX: yFmt.rich,
        entries,
      });
    }
  } else {
    for (const dataX of uniqueCoords) {
      const px = xToPx(dataX);
      if (px === undefined || !Number.isFinite(px)) continue;
      const entries: KiceLineStopEntry[] = [];
      for (const sl of seriesLayouts) {
        const symMap = sl.axis === "y2" ? y2SymMap : ySymMap;
        const unitRich = sl.axis === "y2" ? y2UnitRich : yUnitRich;
        const scaleInv = sl.axis === "y2" && y2Scale ? (py: number) => y2Scale.invert(py) : (py: number) => yScale.invert(py);
        const sampled = sampleSeriesAtDataX(sl.geometry, dataX, scaleInv);
        if (!sampled) continue;

        // For discontinuous step-open jump boundaries, show "before → after" state transition
        let yFmt = formatCoord(sampled.dataY, symMap, unitRich);
        if (sl.isStepOpen) {
          const leftRun = sl.geometry.runs.find((r) => r.points.length === 2 && Math.abs(r.points[1].dataX - dataX) <= 1e-6);
          const rightRun = sl.geometry.runs.find((r) => r.points.length === 2 && Math.abs(r.points[0].dataX - dataX) <= 1e-6);
          if (leftRun && rightRun && Math.abs(leftRun.points[0].dataY - rightRun.points[0].dataY) > 1e-6) {
            const before = formatCoord(leftRun.points[0].dataY, symMap, unitRich);
            const after = formatCoord(rightRun.points[0].dataY, symMap, unitRich);
            yFmt = { rich: `${before.rich} → ${after.rich}`, plain: `${before.plain} → ${after.plain}` };
          }
        }

        entries.push({
          si: sl.si,
          seriesLabel: sl.label,
          seriesRichLabel: sl.richLabel,
          dataY: sampled.dataY,
          px,
          py: sampled.y,
          formattedY: yFmt.plain,
          richY: yFmt.rich,
          strokeColor: sl.strokeColor,
          lineStyle: sl.lineStyle,
          marker: sl.marker,
        });
      }
      if (entries.length === 0) continue;
      const xFmt = formatCoord(dataX, xSymMap, xUnitRich);
      const minPy = Math.min(...entries.map((e) => e.py));
      stops.push({
        index: stops.length,
        key: `x:${dataX}`,
        dataX,
        px,
        py: minPy,
        formattedX: xFmt.plain,
        richX: xFmt.rich,
        entries,
      });
    }
  }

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

  // Keep reference to xScale unused warning-free
  void xScale;

  return {
    spec,
    theme,
    width: W,
    height: H,
    plot,
    hoverAxis,
    xAxisY,
    xUnit,
    yUnit,
    xUnitRich,
    yUnitRich,
    series: seriesLayouts,
    stops,
    legend,
    defsNodes,
    headerNodes,
    underlayNodes,
    overlayNodes,
    footerNodes,
  };
}
