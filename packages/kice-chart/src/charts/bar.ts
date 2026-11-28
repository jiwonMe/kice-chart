/**
 * kice-bar: Categorical Comparison Bars + Stacked / 100% Composition Bars
 * Covers KICE references: 범주 비교 막대 (101), 누적 막대·구성비 띠 (54)
 */

import { renderAnnotationsOver, renderAnnotationsUnder } from "../core/annotations";
import {
  buildKiceChromeNodes,
  buildKiceDocument,
  measureChrome,
  measureYAxisMargin,
  renderNumericXAxis,
  renderNumericYAxis,
  renderPlotBorder,
  resolveFrameSides,
  resolveTicks,
  type PlotRect,
} from "../core/frame";
import { computeLegendBoxLayout, insideLegendCoords, measureLegendBox, type LegendBoxLayout } from "../core/legend";
import { DEFAULT_BAR_FILLS, resolveFill } from "../core/patterns";
import { extent, niceDomain, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, measureText, richText, stripMarkup } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceBarSpec, KiceLegendItem } from "../spec/types";
import type { RenderChartResult } from "./combo";
import { axisLine, barBands, barCategoryAxes, categoryLabelOffset } from "./barAxes";
import { brokenBarScale, renderBarBreak } from "./barBreak";

export interface KiceBarSegment {
  key: string;
  ci: number;
  si: number;
  category: string;
  categoryLabel: string;
  categoryRichLabel: string;
  seriesLabel: string;
  seriesRichLabel: string;
  rawValue: number;
  /** Displayed numeric value (percentage 0..100 for percent layout, else rawValue) */
  value: number;
  start: number;
  end: number;
  /** Category-axis pixel origin */
  pos: number;
  /** Category-axis pixel thickness */
  thickness: number;
  /** Value-axis pixel start edge */
  p0: number;
  /** Value-axis pixel end edge */
  p1: number;
  /** Value-axis baseline pixel coordinate (for grouped entrance animation) */
  basePx: number;
  /** Resolved SVG fill (hex or url(#pattern)) */
  fill: string;
  stroke: string;
  strokeWidth: number;
  insideLabel: boolean;
  /** Rendered data-label SVG AST nodes for this bar */
  labelNodes: SvgElement[];
  /** Transparent pointer hit area (full band for grouped/single bars, segment rect for stacked) */
  hitBox: { x: number; y: number; width: number; height: number };
  formatted: string;
}

export interface KiceBarConnector {
  si: number;
  fromCi: number;
  toCi: number;
  fromKey: string;
  toKey: string;
  fromEdge: number;
  toPos: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth: number;
  dashArray: string;
}

export interface KiceBarLayout {
  spec: KiceBarSpec;
  theme: KiceTheme;
  width: number;
  height: number;
  plot: PlotRect;
  horizontal: boolean;
  layout: "grouped" | "stacked" | "percent";
  isStacked: boolean;
  isPercent: boolean;
  categories: string[];
  categoryLabels: string[];
  categoryRichLabels: string[];
  seriesLabels: string[];
  seriesRichLabels: string[];
  seriesFills: string[];
  values: (number | null)[][];
  percentTotals: number[];
  valueUnit: string;
  valueUnitRich: string;
  groupThousands: boolean;
  segments: KiceBarSegment[];
  connectors: KiceBarConnector[];
  legend: LegendBoxLayout | null;
  defsNodes: SvgElement[];
  headerNodes: SvgChild[];
  underlayNodes: SvgChild[];
  overlayNodes: SvgChild[];
  footerNodes: SvgChild[];
}

function normalizeRichLabel(s: string): string {
  return s.replace(/[\t\n]+/g, " ").replace(/\s+/g, " ").trim();
}

function cleanLabel(s: string): string {
  return stripMarkup(normalizeRichLabel(s));
}

function normalizeRichUnit(unit?: string): string {
  if (!unit) return "";
  const trimmed = normalizeRichLabel(unit);
  const m = /^\((.+)\)$/.exec(trimmed);
  return m ? m[1].trim() : trimmed;
}

function cleanUnit(unit?: string): string {
  return stripMarkup(normalizeRichUnit(unit));
}

function formatBarValue(raw: number, isPercent: boolean, percentVal: number, unit: string, groupThousands: boolean): string {
  const rawStr = formatKiceNumber(raw, undefined, groupThousands);
  if (isPercent) {
    const pctStr = `${formatKiceNumber(percentVal, 1)}%`;
    return unit ? `${rawStr} ${unit} (${pctStr})` : `${rawStr} (${pctStr})`;
  }
  return unit ? `${rawStr} ${unit}` : rawStr;
}

/**
 * Compute full KICE bar layout geometry and static chrome AST without wrapping into an `<svg>`.
 * Shared by both zero-dependency `renderKiceBar` and interactive `<KiceBarChart>`.
 */
export function computeKiceBarLayout(spec: KiceBarSpec, defs = new DefsRegistry(), embedded = false): KiceBarLayout {
  const theme = resolveKiceTheme(spec.theme);
  const orientation = spec.orientation ?? "vertical";
  const layout = spec.layout ?? "grouped";
  const isStacked = layout === "stacked" || layout === "percent";
  const isPercent = layout === "percent";
  const horizontal = orientation === "horizontal";
  const frame = spec.frame ?? "box";
  const pad = spec.padding ?? 8;
  const W = spec.width ?? (horizontal ? 500 : 420);
  const chrome = measureChrome(spec, theme);

  const nCats = spec.categories.length;
  const nSeries = spec.series.length;

  // Compute numeric value range
  const totals: number[] = [];
  const allVals: number[] = [];
  for (let ci = 0; ci < nCats; ci++) {
    let posSum = 0;
    let negSum = 0;
    for (const s of spec.series) {
      const v = s.values[ci] ?? 0;
      allVals.push(v);
      if (v >= 0) posSum += v;
      else negSum += v;
    }
    totals.push(posSum, negSum);
  }

  const valAxisSpec = horizontal ? spec.xAxis : spec.yAxis;
  const catAxisSpec = horizontal ? spec.yAxis : spec.xAxis;

  let valDom: [number, number];
  if (isPercent) {
    valDom = [0, 100];
  } else if (valAxisSpec?.domain) {
    valDom = valAxisSpec.domain;
  } else {
    const [lo, hi] = extent(isStacked ? totals : allVals);
    valDom = niceDomain(lo, hi, 5, { zero: valAxisSpec?.zero !== false, step: valAxisSpec?.step });
  }
  if (valAxisSpec?.reverse) valDom = [valDom[1], valDom[0]];

  const tickScale = brokenBarScale(scaleLinear(valDom, [0, 100]), spec.valueBreak);
  const valTicks = resolveTicks(tickScale, valAxisSpec, 5).filter(({ value }) =>
    !spec.valueBreak || value <= spec.valueBreak.domain[0] || value >= spec.valueBreak.domain[1]);

  // Legend
  const defaultLegendPos = nSeries > 1 || spec.legend?.origin ? (horizontal ? "bottom" : "top-right") : "none";
  const legendPos = spec.legend?.position ?? defaultLegendPos;
  const legendItems: KiceLegendItem[] =
    spec.legend?.items ??
    spec.series.map((s, i) => ({
      label: s.label,
      kind: "bar" as const,
      fill: s.fill ?? (nSeries === 1 ? "solid-light" : DEFAULT_BAR_FILLS[i % DEFAULT_BAR_FILLS.length]),
    }));

  const legendLayout = spec.legend?.layout ?? (legendPos === "bottom" || legendPos === "top" ? "row" : "column");
  const legendSizing = {
    padX: spec.legend?.padX,
    padY: spec.legend?.padY,
    columns: spec.legend?.columns,
    swatchSize: spec.legend?.swatchSize,
    rowHeight: spec.legend?.rowHeight,
  };
  const legendMetrics = legendPos !== "none" ? measureLegendBox(legendItems, legendLayout, theme, spec.legend?.swatchStyle, legendSizing) : { width: 0, height: 0, layout: legendLayout };
  const bottomLegendH = !spec.legend?.origin && legendPos === "bottom" && legendMetrics.height > 0 ? legendMetrics.height + 6 : 0;
  const topLegendH = !spec.legend?.origin && legendPos === "top" && legendMetrics.height > 0 ? legendMetrics.height + 6 : 0;

  // Margins are only estimates for automatic layout. Measured plots bypass the minimum size.
  const labels = spec.categories.map((key, i) => spec.categoryLabels?.[i] ?? key);
  const maxCatW = Math.max(18, ...labels.flatMap((c) => c.split("\n").map((l) => measureText(l, theme.fontSize.axisLabel))));
  const maxCatLines = Math.max(1, ...labels.flatMap((c) => c.split("\t").map((col) => col.split("\n").length)));
  const catLabelOffset = categoryLabelOffset(spec, theme);
  const groupLabelW = Math.max(0, ...(spec.categoryGroups ?? []).map((g) => measureText(g.label, theme.fontSize.axisLabel) + 8));
  const showNumeric = !spec.axisMode || spec.axisMode === "value";
  const numericFrame = spec.axisMode === "value" && valAxisSpec?.arrow !== true ? "none" : frame;
  const leftM = pad + (horizontal ? (catAxisSpec?.hideLabels ? 6 : maxCatW + groupLabelW + catLabelOffset + 2)
    : !showNumeric ? 6 : measureYAxisMargin(valTicks, valAxisSpec, theme));
  const upperAxis = horizontal && showNumeric ? spec.x2Axis ?? (valAxisSpec?.position === "top" ? valAxisSpec : undefined) : undefined;
  const bottomNumeric = horizontal && showNumeric && (spec.x2Axis !== undefined || valAxisSpec?.position !== "top");
  const numericArea = (axis: KiceBarSpec["xAxis"]) => (axis?.hideLabels ? 6 : 22) + (axis?.label ? 18 : 0);
  const rightUnitW = Math.max(14, ...[spec.xAxis?.unit, upperAxis?.unit].map((unit) => (unit ? measureText(unit, theme.fontSize.unit) + 12 : 0)));
  const rightM = pad + Math.max(frame === "axes" ? 16 : 10, rightUnitW, !spec.legend?.origin && legendPos === "right" ? legendMetrics.width + 10 : 0);
  const topUnitH = !horizontal && showNumeric && valAxisSpec?.unit ? theme.fontSize.unit + 12 : !spec.axisMode && frame === "axes" ? 18 : 6;
  const topM = pad + chrome.topTitleH + topLegendH + Math.max(topUnitH, upperAxis ? numericArea(upperAxis) : 0, !horizontal && groupLabelW && !catAxisSpec?.hideLabels ? 12 + theme.fontSize.axisLabel / 2 : 0);
  const xTickAreaH = horizontal ? (bottomNumeric ? numericArea(valAxisSpec) : 6)
    : (catAxisSpec?.hideLabels ? 6 : catLabelOffset + Math.max(9, theme.fontSize.tick * 0.6) + (maxCatLines - 1) * theme.fontSize.tick * 1.15) + (catAxisSpec?.label ? 18 : 0);
  const bottomM = pad + xTickAreaH + bottomLegendH + chrome.bottomFooterH;

  const autoPlotH = horizontal ? Math.max(110, nCats * 46) : 175;
  const H = spec.height ?? Math.ceil((spec.plotRect ? spec.plotRect.y + spec.plotRect.h : topM + autoPlotH) + bottomM);
  const plot: PlotRect = spec.plotRect ?? {
    x: leftM, y: topM, w: Math.max(80, W - leftM - rightM), h: Math.max(70, H - topM - bottomM),
  };

  const underlayNodes: SvgChild[] = [];
  const linearValueScale = horizontal
    ? scaleLinear(valDom, [crisp(plot.x), crisp(plot.x + plot.w)])
    : scaleLinear(valDom, [crisp(plot.y + plot.h), crisp(plot.y)]);
  const valScale = brokenBarScale(linearValueScale, spec.valueBreak);
  const catScale = barBands(spec, plot);

  const xToPx = (x: number | string) => {
    if (horizontal) return valScale(Number(x));
    return typeof x === "string" ? catScale.center(x) : catScale.center(spec.categories[x] ?? "");
  };
  const yToPx = (y: number) => (horizontal ? catScale.center(spec.categories[y] ?? "") : valScale(y));

  underlayNodes.push(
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

  const category = barCategoryAxes(spec, catScale, plot, theme, defs, maxCatW);
  const axisNodes: SvgElement[] = [];
  const gridNodes: SvgElement[] = [];
  if (showNumeric) {
    const numeric = horizontal
      ? renderNumericXAxis({ scale: valScale, ticks: valTicks, axis: spec.x2Axis ? { ...valAxisSpec, position: "bottom" } : valAxisSpec, plot, frame: numericFrame, theme, defs })
      : renderNumericYAxis({ scale: valScale, ticks: valTicks, axis: valAxisSpec, side: "left", plot, frame: numericFrame, theme, defs });
    gridNodes.push(...numeric.grid);
    axisNodes.push(...numeric.axis);
    if (!horizontal && ((spec.axisMode === "value" && numericFrame !== "axes") || (frame === "axes" && valAxisSpec?.arrow === false))) {
      axisNodes.unshift(axisLine(plot.x, plot.y, plot.x, plot.y + plot.h, theme));
    }
    const frameSides = resolveFrameSides(numericFrame);
    if (horizontal) {
      if (upperAxis && !frameSides?.top) axisNodes.unshift(axisLine(plot.x, plot.y, plot.x + plot.w, plot.y, theme));
      if (bottomNumeric && !frameSides?.bottom && (numericFrame === "axes" ? valAxisSpec?.arrow === false : spec.axisMode === "value" || spec.x2Axis)) {
        axisNodes.unshift(axisLine(plot.x, plot.y + plot.h, plot.x + plot.w, plot.y + plot.h, theme));
      }
    }
    if (horizontal && spec.x2Axis) {
      const axis = { ...spec.x2Axis, position: "top" as const };
      const [lo, hi] = axis.domain ?? [0, 100];
      const scale = scaleLinear(axis.reverse ? [hi, lo] : [lo, hi], [crisp(plot.x), crisp(plot.x + plot.w)]);
      const upper = renderNumericXAxis({ scale, ticks: resolveTicks(scale, axis), axis, plot, frame: numericFrame, theme, defs });
      gridNodes.push(...upper.grid);
      axisNodes.push(...upper.axis);
    }
  }
  gridNodes.push(...category.grid);
  underlayNodes.push(el("g", { class: "kc-grid" }, gridNodes));
  axisNodes.push(...category.axis);

  // Zero baseline, projected to the nearest edge for one-sided domains.
  const lo = Math.min(...valDom), hi = Math.max(...valDom);
  const clampValue = (v: number) => Math.max(lo, Math.min(hi, v));
  const hasNeg = lo < 0 && hi > 0;
  const drawZeroLine = (hasNeg && !spec.axisMode) || spec.axisMode === "baseline";
  const basePx = valScale(clampValue(0));
  const zeroLinePx = crisp(basePx);
  const valueToEdge = (v: number) => (drawZeroLine && v === 0 ? zeroLinePx : valScale(clampValue(v)));
  const zeroBaseEdge = valueToEdge(0);

  const localCut = spec.valueBreak?.local ? spec.valueBreak : undefined;
  const cutIntervals: [number, number][] = [];
  if (localCut && showNumeric) {
    const spine = horizontal ? plot.y + (valAxisSpec?.position === "top" ? 0 : plot.h) : plot.x;
    cutIntervals.push([spine - 6, spine + 6]);
  }

  const segments: KiceBarSegment[] = [];
  const connectors: KiceBarConnector[] = [];
  const bandW = Math.min(catScale.step, catScale.bandwidth * Math.max(0, spec.barWidthRatio ?? 1));
  const slots = isStacked ? 1 : Math.max(1, nSeries);
  const gap = slots === 1 ? 0 : Math.min(Math.max(0, spec.groupGap ?? 2), Math.max(0, bandW - slots) / (slots - 1));
  const thickness = (bandW - (slots - 1) * gap) / slots;
  const inside = (spec.labelPosition ?? (isStacked ? "inside" : "outside")) === "inside";
  const dataSize = theme.fontSize.dataLabel - (isStacked ? 1.5 : 0.5);
  const groupThousands = valTicks.some((t) => /\d,\d{3}/.test(t.label));
  const valueUnitRich = normalizeRichUnit(valAxisSpec?.unit);
  const valueUnit = cleanUnit(valAxisSpec?.unit);
  const percentTotals: number[] = [];

  const seriesFills = spec.series.map((s, si) => {
    const fallback = !isStacked && nSeries === 1 ? "solid-light" : DEFAULT_BAR_FILLS[si % DEFAULT_BAR_FILLS.length];
    return resolveFill(s.fill ?? fallback, defs, theme, si);
  });

  type Boundary = { edge: number; tip: number; sign: number; ci: number; key: string };
  let previous = new Map<number, Boundary>();
  spec.categories.forEach((cat, ci) => {
    const center = catScale.center(cat);
    const values = spec.series.map((s) => s.values[ci] ?? NaN);
    const total = isPercent ? values.reduce((sum, v) => sum + (Number.isFinite(v) && v > 0 ? v : 0), 0) : 0;
    percentTotals.push(total);
    if (center === undefined || !(thickness > 0)) return;
    const bandStart = center - bandW / 2;
    const boundaries = new Map<number, Boundary>();
    const connect = isStacked && spec.stackConnectors;
    const lastPositive = isPercent || connect ? values.findLastIndex((v) => Number.isFinite(v) && v > 0) : -1;
    const lastNegative = connect && !isPercent ? values.findLastIndex((v) => Number.isFinite(v) && v < 0) : -1;
    let positive = 0, negative = 0;

    spec.series.forEach((s, si) => {
      const raw = values[si];
      if (!Number.isFinite(raw) || (isStacked && raw === 0) || (isPercent && raw < 0)) return;
      const value = isPercent ? (raw / total) * 100 : raw;
      const start = !isStacked ? 0 : value < 0 ? negative : positive;
      const end = isPercent && si === lastPositive ? 100 : start + value;
      if (isStacked && value < 0) negative = end;
      if (isStacked && value > 0) positive = end;
      const p0 = valueToEdge(start), p1 = valueToEdge(end);
      const length = Math.abs(p1 - p0);
      const pos = bandStart + (isStacked ? 0 : si * (thickness + gap));
      const minPx = Math.min(p0, p1);
      const segKey = `${cat}|${si}`;

      if (localCut && Math.min(start, end) <= localCut.domain[0] && Math.max(start, end) >= localCut.domain[1]) {
        cutIntervals.push([pos - 5, pos + thickness + 5]);
      }

      if (connect && end >= lo && end <= hi && si !== (value < 0 ? lastNegative : lastPositive)) {
        const prev = previous.get(si);
        if (prev && prev.sign === Math.sign(value) && prev.edge < pos) {
          connectors.push({
            si,
            fromCi: prev.ci,
            toCi: ci,
            fromKey: prev.key,
            toKey: segKey,
            fromEdge: prev.edge,
            toPos: pos,
            x1: horizontal ? prev.tip : prev.edge,
            y1: horizontal ? prev.edge : prev.tip,
            x2: horizontal ? p1 : pos,
            y2: horizontal ? pos : p1,
            stroke: theme.ink,
            strokeWidth: theme.stroke.leader,
            dashArray: "3 2",
          });
        }
        boundaries.set(si, { edge: pos + thickness, tip: p1, sign: Math.sign(value), ci, key: segKey });
      }

      if (length === 0 && (raw !== 0 || end < lo || end > hi || inside)) return;
      const fallback = !isStacked && nSeries === 1 ? "solid-light" : DEFAULT_BAR_FILLS[si % DEFAULT_BAR_FILLS.length];
      const fill = resolveFill(s.fills?.[ci] ?? s.fill ?? fallback, defs, theme, si);
      const width = horizontal ? length : thickness;
      const height = horizontal ? thickness : length;

      const labelNodes: SvgElement[] = [];
      const custom = s.labels?.[ci];
      if ((spec.showValues || custom != null) && custom !== "" && (inside || (end >= lo && end <= hi))) {
        const lines = (custom ?? formatKiceNumber(value, isPercent ? 1 : undefined, groupThousands)).split("\n");
        const leading = dataSize * 1.15;
        const textHeight = dataSize + (lines.length - 1) * leading;
        if (!(inside && custom == null && (measureText(lines[0], dataSize) + 2 > width || textHeight + 2 > height))) {
          const direction = Math.sign(p1 - p0) || Math.sign(valScale(hi) - valScale(lo));
          const labelVal = inside ? (p0 + p1) / 2 : p1 + direction * (horizontal ? 5 : 3.5 + textHeight / 2);
          const labelCat = pos + thickness / 2;
          const lightInk = inside && (fill === theme.fills.dark || fill === theme.fills.black);
          const outsideCrowded = !inside && !horizontal && slots > 1 && measureText(lines[0], dataSize) > width + gap;
          const halo = outsideCrowded || (inside && !lightInk && ![theme.fills.white, theme.fills.light, theme.fills.mid].includes(fill));
          lines.forEach((line, i) =>
            labelNodes.push(
              richText(line, {
                x: horizontal ? labelVal : labelCat,
                y: (horizontal ? labelCat : labelVal) + (i - (lines.length - 1) / 2) * leading,
                anchor: horizontal && !inside ? (direction > 0 ? "start" : "end") : "middle",
                size: dataSize,
                fill: lightInk ? theme.paper : theme.ink,
                halo,
                haloWidth: outsideCrowded ? 2.4 : undefined,
                theme,
              }),
            ),
          );
        }
      }

      const hitBox = isStacked
        ? { x: horizontal ? minPx : pos, y: horizontal ? pos : minPx, width, height }
        : horizontal
          ? { x: plot.x, y: pos, width: plot.w, height: thickness }
          : { x: pos, y: plot.y, width: thickness, height: plot.h };

      segments.push({
        key: segKey,
        ci,
        si,
        category: cat,
        categoryLabel: cleanLabel(labels[ci]),
        categoryRichLabel: normalizeRichLabel(labels[ci]),
        seriesLabel: cleanLabel(s.label),
        seriesRichLabel: normalizeRichLabel(s.label),
        rawValue: raw,
        value,
        start,
        end,
        pos,
        thickness,
        p0,
        p1,
        basePx: zeroBaseEdge,
        fill,
        stroke: theme.ink,
        strokeWidth: theme.stroke.barOutline,
        insideLabel: inside,
        labelNodes,
        hitBox,
        formatted: formatBarValue(raw, isPercent, value, valueUnit, groupThousands),
      });
    });
    previous = boundaries;
  });

  const overlayNodes: SvgChild[] = [];
  if (drawZeroLine) {
    overlayNodes.push(
      horizontal
        ? el("line", { x1: zeroLinePx, y1: crisp(plot.y), x2: zeroLinePx, y2: crisp(plot.y + plot.h), stroke: theme.ink, "stroke-width": theme.stroke.zeroLine })
        : el("line", { x1: crisp(plot.x), y1: zeroLinePx, x2: crisp(plot.x + plot.w), y2: zeroLinePx, stroke: theme.ink, "stroke-width": theme.stroke.zeroLine }),
    );
  }

  const border = spec.axisMode ? null : renderPlotBorder(plot, frame, theme);
  if (border) overlayNodes.push(border);
  overlayNodes.push(el("g", { class: "kc-axes" }, axisNodes));
  if (spec.valueBreak && valScale !== linearValueScale) {
    overlayNodes.push(renderBarBreak(spec.valueBreak, valScale, plot, horizontal, theme, localCut ? cutIntervals : undefined));
  }

  overlayNodes.push(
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

  let legend: LegendBoxLayout | null = null;
  if (legendPos !== "none" && legendItems.length > 0) {
    let lx: number;
    let ly: number;
    if (spec.legend?.origin) {
      [lx, ly] = spec.legend.origin;
    } else if (legendPos === "bottom") {
      lx = plot.x + (plot.w - legendMetrics.width) / 2;
      ly = plot.y + plot.h + xTickAreaH + 1;
    } else if (legendPos === "top") {
      lx = plot.x + (plot.w - legendMetrics.width) / 2;
      ly = pad + chrome.topTitleH + 2;
    } else if (legendPos === "right") {
      lx = plot.x + plot.w + 10;
      ly = plot.y + 4;
    } else {
      const c = insideLegendCoords(legendPos, plot, legendMetrics, spec.legend?.inset ?? 5);
      lx = c.x;
      ly = c.y;
    }
    legend = computeLegendBoxLayout({
      items: legendItems,
      x: lx,
      y: ly,
      layout: legendLayout,
      framed: spec.legend?.framed,
      swatchStyle: spec.legend?.swatchStyle,
      voice: spec.legend?.voice,
      ...legendSizing,
      theme,
      defs,
    });
  }

  const { header: headerNodes, footer: footerNodes } = buildKiceChromeNodes({
    width: W,
    height: H,
    spec,
    theme,
    titleCenterX: plot.x + plot.w / 2,
    embedded,
  });

  const defsNodes = (defs.toElement()?.children ?? []) as SvgElement[];

  return {
    spec,
    theme,
    width: W,
    height: H,
    plot,
    horizontal,
    layout,
    isStacked,
    isPercent,
    categories: spec.categories,
    categoryLabels: labels.map(cleanLabel),
    categoryRichLabels: labels.map(normalizeRichLabel),
    seriesLabels: spec.series.map((s) => cleanLabel(s.label)),
    seriesRichLabels: spec.series.map((s) => normalizeRichLabel(s.label)),
    seriesFills,
    values: spec.series.map((s) => s.values),
    percentTotals,
    valueUnit,
    valueUnitRich,
    groupThousands,
    segments,
    connectors,
    legend,
    defsNodes,
    headerNodes,
    underlayNodes,
    overlayNodes,
    footerNodes,
  };
}

export function renderKiceBar(spec: KiceBarSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const layout = computeKiceBarLayout(spec, defs, embedded);
  const body: SvgChild[] = [...layout.underlayNodes];

  if (layout.connectors.length > 0) {
    body.push(
      el(
        "g",
        { class: "kc-stack-connectors" },
        layout.connectors.map((c) =>
          el("line", {
            x1: c.x1,
            y1: c.y1,
            x2: c.x2,
            y2: c.y2,
            stroke: c.stroke,
            "stroke-width": c.strokeWidth,
            "stroke-dasharray": c.dashArray,
          }),
        ),
      ),
    );
  }

  const barNodes: SvgElement[] = [];
  const labelNodes: SvgElement[] = [];
  for (const seg of layout.segments) {
    const length = Math.abs(seg.p1 - seg.p0);
    if (length > 0) {
      const minPx = Math.min(seg.p0, seg.p1);
      barNodes.push(
        el("rect", {
          x: layout.horizontal ? minPx : seg.pos,
          y: layout.horizontal ? seg.pos : minPx,
          width: layout.horizontal ? length : seg.thickness,
          height: layout.horizontal ? seg.thickness : length,
          fill: seg.fill,
          stroke: seg.stroke,
          "stroke-width": seg.strokeWidth,
        }),
      );
    }
    labelNodes.push(...seg.labelNodes);
  }

  body.push(el("g", { class: "kc-bars" }, barNodes));
  if (labelNodes.length > 0) body.push(el("g", { class: "kc-bar-labels" }, labelNodes));
  body.push(...layout.overlayNodes);

  if (layout.legend) {
    const children: SvgElement[] = [];
    if (layout.legend.frameNode) children.push(layout.legend.frameNode);
    for (const item of layout.legend.items) children.push(...item.nodes);
    body.push(el("g", { class: "kc-legend" }, children));
  }

  return {
    node: buildKiceDocument({
      width: layout.width,
      height: layout.height,
      spec,
      theme: layout.theme,
      defs,
      body,
      titleCenterX: layout.plot.x + layout.plot.w / 2,
      embedded,
    }),
    width: layout.width,
    height: layout.height,
  };
}
