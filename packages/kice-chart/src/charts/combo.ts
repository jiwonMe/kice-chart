/**
 * kice-combo: Dual-axis Bar + Line / Bar + Point composite chart
 * Covers KICE references: 막대·선 복합 그래프, 막대·점 복합 그래프 (기후 그래프 등)
 */

import { renderAnnotationsOver, renderAnnotationsUnder } from "../core/annotations";
import {
  buildKiceChromeNodes,
  buildKiceDocument,
  measureChrome,
  measureYAxisMargin,
  renderCategoryXAxis,
  renderNumericYAxis,
  renderPlotBorder,
  resolveTicks,
  type PlotRect,
} from "../core/frame";
import { computeLegendBoxLayout, insideLegendCoords, measureLegendBox, type LegendBoxLayout } from "../core/legend";
import {
  DEFAULT_BAR_FILLS,
  DEFAULT_LINE_STYLES,
  DEFAULT_MARKER_SHAPES,
  lineDashArray,
  registerArrowMarker,
  registerAxisArrowMarker,
  renderMarker,
  resolveFill,
  type KiceLineStyle,
  type KiceMarkerShape,
} from "../core/patterns";
import { extent, niceDomain, scaleBand, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, richText, stripMarkup } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceComboSpec, KiceLegendItem } from "../spec/types";
import { brokenBarScale, renderBarBreak } from "./barBreak";

export interface RenderChartResult {
  node: SvgElement;
  width: number;
  height: number;
}

export interface KiceComboBarSeg {
  key: string;
  ci: number;
  si: number;
  category: string;
  categoryLabel: string;
  seriesLabel: string;
  axis: "y" | "y2";
  rawValue: number;
  x: number;
  width: number;
  p0: number;
  p1: number;
  basePx: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  hitBox: { x: number; y: number; width: number; height: number };
  formatted: string;
}

export interface KiceComboLinePoint {
  key: string;
  ci: number;
  li: number;
  category: string;
  categoryLabel: string;
  seriesLabel: string;
  axis: "y" | "y2";
  value: number;
  x: number;
  y: number;
  marker: KiceMarkerShape;
  markerRadius: number;
  formatted: string;
}

export interface KiceComboLineSeriesLayout {
  li: number;
  label: string;
  axis: "y" | "y2";
  pointsOnly: boolean;
  lineStyle: KiceLineStyle;
  marker: KiceMarkerShape;
  markerRadius: number;
  pathD: string | null;
  points: KiceComboLinePoint[];
}

export interface KiceComboLayout {
  spec: KiceComboSpec;
  theme: KiceTheme;
  width: number;
  height: number;
  plot: PlotRect;
  stacked: boolean;
  categories: string[];
  categoryLabels: string[];
  categoryRichLabels: string[];
  categoryCenters: number[];
  barSeriesMeta: { label: string; richLabel: string; fill: string; axis: "y" | "y2"; unit: string; richUnit: string }[];
  lineSeriesMeta: { label: string; richLabel: string; lineStyle: KiceLineStyle; marker: KiceMarkerShape; axis: "y" | "y2"; unit: string; richUnit: string }[];
  barValues: (number | null)[][];
  lineValues: (number | null)[][];
  barSegs: KiceComboBarSeg[];
  lineSeries: KiceComboLineSeriesLayout[];
  linePoints: KiceComboLinePoint[];
  zeroLineNode: SvgElement | null;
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

function formatWithUnit(v: number, unit: string): string {
  const s = formatKiceNumber(v);
  return unit ? `${s} ${unit}` : s;
}

export function computeKiceComboLayout(spec: KiceComboSpec, defs = new DefsRegistry(), embedded = false): KiceComboLayout {
  const theme = resolveKiceTheme(spec.theme);
  const frame = spec.frame ?? "box";
  const pad = spec.padding ?? 8;
  const W = spec.width ?? 520;
  const chrome = measureChrome(spec, theme);

  const hasY2 =
    Boolean(spec.y2Axis) ||
    spec.bars.some((b) => b.axis === "y2") ||
    spec.lines.some((l) => l.axis === "y2");

  const stacked = spec.barLayout === "stacked";
  const axes = [...new Set(spec.bars.map((b) => b.axis ?? "y"))];
  const slots = spec.bars.map((b, i) => (stacked ? axes.indexOf(b.axis ?? "y") : i));
  const totals = axes.map(() => spec.categories.map(() => ({ positive: 0, negative: 0 })));
  const segments = spec.bars.map((b) =>
    spec.categories.map((_, i) => {
      const v = b.values[i];
      if (v == null || !Number.isFinite(v)) return null;
      if (!stacked) return [0, v] as const;
      const acc = totals[axes.indexOf(b.axis ?? "y")][i];
      const sign = v < 0 ? "negative" : "positive";
      const start = acc[sign];
      acc[sign] += v;
      return [start, acc[sign]] as const;
    }),
  );

  const y1Vals: number[] = [];
  const y2Vals: number[] = [];
  segments.forEach((series, i) => {
    const target = spec.bars[i].axis === "y2" ? y2Vals : y1Vals;
    for (const seg of series) if (seg) target.push(seg[1]);
  });
  for (const l of spec.lines) {
    const target = l.axis === "y2" ? y2Vals : y1Vals;
    for (const v of l.values) if (v !== null && Number.isFinite(v)) target.push(v);
  }

  const computeDomain = (vals: number[], axisSpec?: KiceComboSpec["yAxis"]): [number, number] => {
    if (axisSpec?.domain) return axisSpec.reverse ? [axisSpec.domain[1], axisSpec.domain[0]] : axisSpec.domain;
    const [lo, hi] = extent(vals);
    const d = niceDomain(lo, hi, 6, { zero: axisSpec?.zero !== false, step: axisSpec?.step });
    return axisSpec?.reverse ? [d[1], d[0]] : d;
  };

  const y1Dom = computeDomain(y1Vals, spec.yAxis);
  const y2Dom = hasY2 ? computeDomain(y2Vals, spec.y2Axis) : null;

  const legendPos = spec.legend?.position ?? "bottom-right";
  const legendItems: KiceLegendItem[] =
    spec.legend?.items ?? [
      ...spec.lines.map((l, i) => ({
        label: l.label,
        kind: (l.pointsOnly ? "marker" : "line") as "line" | "marker",
        lineStyle: l.lineStyle ?? DEFAULT_LINE_STYLES[i % DEFAULT_LINE_STYLES.length],
        marker: l.marker ?? (l.pointsOnly ? DEFAULT_MARKER_SHAPES[i % DEFAULT_MARKER_SHAPES.length] : "square"),
      })),
      ...spec.bars.map((b, i) => ({
        label: b.label,
        kind: "bar" as const,
        fill: b.fill ?? (spec.bars.length === 1 ? "solid-light" : DEFAULT_BAR_FILLS[i % DEFAULT_BAR_FILLS.length]),
      })),
    ];

  const legendLayout = spec.legend?.layout ?? (legendPos === "bottom" || legendPos === "top" ? "row" : "column");
  const legendPad = { padX: spec.legend?.padX, padY: spec.legend?.padY };
  const legendMetrics = legendPos !== "none" ? measureLegendBox(legendItems, legendLayout, theme, spec.legend?.swatchStyle, legendPad) : { width: 0, height: 0, layout: legendLayout };
  const bottomLegendH = legendPos === "bottom" && legendMetrics.height > 0 ? legendMetrics.height + 10 : 0;
  const topLegendH = legendPos === "top" && legendMetrics.height > 0 ? legendMetrics.height + 10 : 0;

  const cut = spec.valueBreak;
  const inDomain = (interval: [number, number], dom: [number, number]) =>
    Math.min(...dom) < interval[0] && interval[0] < interval[1] && interval[1] < Math.max(...dom);
  if (
    cut &&
    (!(cut.at > 0 && cut.at < 1) ||
      !inDomain(cut.domain, y1Dom) ||
      (y2Dom && (!cut.y2Domain || !inDomain(cut.y2Domain, y2Dom) || (y1Dom[1] > y1Dom[0]) !== (y2Dom[1] > y2Dom[0]))))
  ) {
    throw new RangeError("kice-combo: valueBreak requires an interior cut on each axis and matching axis directions");
  }
  const cut2 = cut?.y2Domain ? { ...cut, domain: cut.y2Domain } : undefined;
  const visibleTick = (v: number, interval?: [number, number]) => !interval || v <= interval[0] || v >= interval[1];
  const y1Ticks = resolveTicks(scaleLinear(y1Dom, [100, 0]), spec.yAxis, 6).filter((t) => visibleTick(t.value, cut?.domain));
  const y2Ticks = y2Dom ? resolveTicks(scaleLinear(y2Dom, [100, 0]), spec.y2Axis, 6).filter((t) => visibleTick(t.value, cut2?.domain)) : [];

  const leftM = pad + measureYAxisMargin(y1Ticks, spec.yAxis, theme);
  const rightLegendW = legendPos === "right" && legendMetrics.width > 0 ? legendMetrics.width + 16 : 0;
  const rightAxisW = y2Dom ? measureYAxisMargin(y2Ticks, spec.y2Axis, theme) : 0;
  const rightM = pad + rightLegendW + Math.max(rightAxisW, spec.xAxis?.unit ? measureTextWidthSafe(spec.xAxis.unit, theme.fontSize.unit) + 12 : 14);
  const unitTopH = spec.yAxis?.unit || spec.y2Axis?.unit ? theme.fontSize.unit + 12 : frame === "axes" ? 16 : 4;
  const topM = pad + chrome.topTitleH + topLegendH + unitTopH;
  const labelRows = Math.max(1, ...spec.categories.flatMap((cat) => cat.split("\t").map((col) => col.split("\n").length)));
  const categoryLabelH = spec.xAxis?.hideLabels ? 0 : 18 + (labelRows - 1) * theme.fontSize.tick * 1.12;
  const xLabelH = categoryLabelH + 6 + (spec.xAxis?.label ? 18 : 0) + (spec.periods?.length ? theme.fontSize.axisLabel + 14 : 0);
  const bottomM = pad + xLabelH + bottomLegendH + chrome.bottomFooterH;

  const H = spec.height ?? Math.ceil((spec.plotRect ? spec.plotRect.y + spec.plotRect.h : topM + 190) + bottomM);
  const plot: PlotRect = spec.plotRect ?? {
    x: leftM,
    y: topM,
    w: Math.max(80, W - leftM - rightM),
    h: Math.max(80, H - topM - bottomM),
  };

  const xScale = scaleBand(spec.categories, [plot.x, plot.x + plot.w], 0.34, spec.categoryDividers ? 0.17 : 0.3);
  const y1Scale = brokenBarScale(scaleLinear(y1Dom, [crisp(plot.y + plot.h), crisp(plot.y)]), cut);
  const y2Scale = y2Dom ? brokenBarScale(scaleLinear(y2Dom, [crisp(plot.y + plot.h), crisp(plot.y)]), cut2) : null;
  const scaleFor = (axis?: "y" | "y2") => (axis === "y2" && y2Scale ? y2Scale : y1Scale);

  const hasNegative = y1Vals.some((v) => v < 0) || y2Vals.some((v) => v < 0);
  const drawZero = spec.zeroLine ?? hasNegative;

  const y1UnitRich = normalizeRichUnit(spec.yAxis?.unit);
  const y2UnitRich = normalizeRichUnit(spec.y2Axis?.unit);
  const y1Unit = cleanUnit(spec.yAxis?.unit);
  const y2Unit = cleanUnit(spec.y2Axis?.unit);
  const unitFor = (axis?: "y" | "y2") => (axis === "y2" ? y2Unit : y1Unit);
  const richUnitFor = (axis?: "y" | "y2") => (axis === "y2" ? y2UnitRich : y1UnitRich);

  const underlayNodes: SvgChild[] = [];
  underlayNodes.push(
    ...renderAnnotationsUnder(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xToPx: (x) => (typeof x === "string" ? xScale.center(x) : xScale.center(spec.categories[x] ?? "")),
      yToPx: (y, axis) => scaleFor(axis)(y),
      theme,
      defs,
    }),
  );

  const y1Rendered = renderNumericYAxis({ scale: y1Scale, ticks: y1Ticks, axis: spec.yAxis, side: "left", plot, frame, theme, defs });
  const y2Rendered = y2Scale
    ? renderNumericYAxis({ scale: y2Scale, ticks: y2Ticks, axis: spec.y2Axis, side: "right", plot, frame, theme, defs })
    : { grid: [], axis: [] };

  if (frame === "axes" && y2Scale) {
    const arrow = spec.y2Axis?.arrow !== false;
    y2Rendered.axis.unshift(
      el("line", {
        x1: crisp(plot.x + plot.w),
        x2: crisp(plot.x + plot.w),
        y1: plot.y + plot.h,
        y2: plot.y - (arrow ? 10 : 0),
        stroke: theme.ink,
        "stroke-width": theme.stroke.axis,
        "marker-end": arrow ? `url(#${registerAxisArrowMarker(defs, theme)})` : undefined,
      }),
    );
  }
  underlayNodes.push(el("g", { class: "kc-grid" }, [...y1Rendered.grid, ...y2Rendered.grid]));

  if (spec.categoryDividers && spec.categories.length > 1) {
    const divNodes: SvgElement[] = [];
    for (let i = 0; i < spec.categories.length - 1; i++) {
      const cat = spec.categories[i];
      const divX = crisp((xScale(cat) ?? 0) + xScale.bandwidth + (xScale.step - xScale.bandwidth) / 2);
      divNodes.push(el("line", { x1: divX, y1: plot.y, x2: divX, y2: plot.y + plot.h, stroke: theme.inkMuted, "stroke-width": 0.72 }));
    }
    underlayNodes.push(el("g", { class: "kc-category-dividers" }, divNodes));
  }

  const barGroupN = Math.max(1, stacked ? axes.length : spec.bars.length);
  const ratio = spec.barWidthRatio ?? 0.62;
  const groupW = xScale.step * ratio;
  const subW = groupW / barGroupN;
  const barW = Math.max(1, subW - (barGroupN > 1 ? 1 : 0));
  const barX = (cx: number, si: number) => crisp(cx - groupW / 2 + slots[si] * subW);

  const categoryRichLabels = spec.categories.map(normalizeRichLabel);
  const categoryLabels = spec.categories.map(cleanLabel);
  const categoryCenters = spec.categories.map((cat) => xScale.center(cat) ?? plot.x);

  const barSegs: KiceComboBarSeg[] = [];
  const barSeriesMeta = spec.bars.map((series, si) => {
    const axis = series.axis ?? "y";
    const fill = resolveFill(series.fill ?? (spec.bars.length === 1 ? "solid-light" : DEFAULT_BAR_FILLS[si % DEFAULT_BAR_FILLS.length]), defs, theme, si);
    const unit = unitFor(axis);
    const yS = scaleFor(axis);
    const [d0, d1] = yS.domain;
    const lo = Math.min(d0, d1);
    const hi = Math.max(d0, d1);
    const clamp = (v: number) => Math.min(hi, Math.max(lo, v));
    const zeroLineY = drawZero && lo < 0 && hi > 0 ? crisp(yS(0)) : null;
    const edgeY = (v: number) => (zeroLineY !== null && v === 0 ? zeroLineY : yS(clamp(v)));
    const zeroBase = edgeY(0);

    spec.categories.forEach((cat, ci) => {
      const seg = segments[si][ci];
      const cx = xScale.center(cat);
      const raw = series.values[ci];
      if (!seg || cx === undefined || raw === null || raw === undefined || !Number.isFinite(raw)) return;
      const p0 = edgeY(seg[0]);
      const p1 = edgeY(seg[1]);
      const h = Math.abs(p1 - p0);
      if (h === 0 && raw !== 0) return;
      const x = barX(cx, si);
      const yTop = Math.min(p0, p1);
      barSegs.push({
        key: `bar|${cat}|${si}`,
        ci,
        si,
        category: cat,
        categoryLabel: categoryLabels[ci],
        seriesLabel: cleanLabel(series.label),
        axis,
        rawValue: raw,
        x,
        width: barW,
        p0,
        p1,
        basePx: zeroBase,
        fill,
        stroke: theme.ink,
        strokeWidth: theme.stroke.barOutline,
        hitBox: stacked
          ? { x, y: yTop, width: barW, height: Math.max(4, h) }
          : { x, y: plot.y, width: barW, height: plot.h },
        formatted: formatWithUnit(raw, unit),
      });
    });

    return { label: cleanLabel(series.label), richLabel: normalizeRichLabel(series.label), fill, axis, unit, richUnit: richUnitFor(axis) };
  });

  let zeroLineNode: SvgElement | null = null;
  if (drawZero) {
    const [d0, d1] = y1Scale.domain;
    if (Math.min(d0, d1) < 0 && Math.max(d0, d1) > 0) {
      const zy = crisp(y1Scale(0));
      zeroLineNode = el("line", {
        x1: plot.x,
        y1: zy,
        x2: plot.x + plot.w,
        y2: zy,
        stroke: theme.ink,
        "stroke-width": theme.stroke.zeroLine,
      });
    }
  }

  const lineSeries: KiceComboLineSeriesLayout[] = [];
  const linePoints: KiceComboLinePoint[] = [];
  const lineSeriesMeta = spec.lines.map((series, li) => {
    const axis = series.axis ?? "y";
    const unit = unitFor(axis);
    const yS = scaleFor(axis);
    const lineStyle = series.lineStyle ?? DEFAULT_LINE_STYLES[li % DEFAULT_LINE_STYLES.length];
    const marker = series.marker ?? (series.pointsOnly ? DEFAULT_MARKER_SHAPES[li % DEFAULT_MARKER_SHAPES.length] : "square");
    const markerRadius = series.markerRadius ?? 2.6;
    const pts: KiceComboLinePoint[] = [];

    spec.categories.forEach((cat, ci) => {
      const val = series.values[ci];
      if (val === null || val === undefined || !Number.isFinite(val)) return;
      const cx = xScale.center(cat);
      if (cx === undefined) return;
      const bi = series.alignToBar;
      const x = bi !== undefined && slots[bi] !== undefined ? barX(cx, bi) + barW / 2 : cx;
      const pt: KiceComboLinePoint = {
        key: `line|${cat}|${li}`,
        ci,
        li,
        category: cat,
        categoryLabel: categoryLabels[ci],
        seriesLabel: cleanLabel(series.label),
        axis,
        value: val,
        x,
        y: yS(val),
        marker,
        markerRadius,
        formatted: formatWithUnit(val, unit),
      };
      pts.push(pt);
      linePoints.push(pt);
    });

    const pathD = !series.pointsOnly && pts.length > 1 ? pts.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ") : null;

    lineSeries.push({
      li,
      label: cleanLabel(series.label),
      axis,
      pointsOnly: Boolean(series.pointsOnly),
      lineStyle,
      marker,
      markerRadius,
      pathD,
      points: pts,
    });

    return { label: cleanLabel(series.label), richLabel: normalizeRichLabel(series.label), lineStyle, marker, axis, unit, richUnit: richUnitFor(axis) };
  });

  const overlayNodes: SvgChild[] = [];
  const border = renderPlotBorder(plot, frame, theme);
  if (border) overlayNodes.push(border);
  overlayNodes.push(
    el("g", { class: "kc-axes" }, [
      ...y1Rendered.axis,
      ...y2Rendered.axis,
      ...renderCategoryXAxis({ scale: xScale, axis: spec.xAxis, plot, frame, theme, defs, separators: spec.categorySeparators }),
    ]),
  );

  if (spec.periods?.length) {
    const y = plot.y + plot.h + categoryLabelH + (spec.xAxis?.label ? 18 : 0) + 8;
    const arrow = registerArrowMarker(defs, theme);
    const periods = spec.periods.flatMap(({ from, to, label }) => {
      const x1 = xScale.center(from), x2 = xScale.center(to);
      if (x1 === undefined || x2 === undefined || x1 === x2) return [];
      return [
        el("line", { x1, x2, y1: y, y2: y, stroke: theme.ink, "stroke-width": theme.stroke.axis, "marker-end": `url(#${arrow})` }),
        richText(label, { x: (x1 + x2) / 2, y: y + theme.fontSize.axisLabel, anchor: "middle", size: theme.fontSize.axisLabel, theme }),
      ];
    });
    overlayNodes.push(el("g", { class: "kc-periods" }, periods));
  }

  if (cut) overlayNodes.push(renderBarBreak(cut, y1Scale, plot, false, theme));

  overlayNodes.push(
    ...renderAnnotationsOver(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xToPx: (x) => (typeof x === "string" ? xScale.center(x) : xScale.center(spec.categories[x] ?? "")),
      yToPx: (y, axis) => scaleFor(axis)(y),
      theme,
      defs,
    }),
  );

  let legend: LegendBoxLayout | null = null;
  if (legendPos !== "none" && legendItems.length > 0) {
    let lx: number;
    let ly: number;
    if (legendPos === "bottom") {
      lx = plot.x + (plot.w - legendMetrics.width) / 2;
      ly = plot.y + plot.h + xLabelH + 4;
    } else if (legendPos === "top") {
      lx = plot.x + (plot.w - legendMetrics.width) / 2;
      ly = pad + chrome.topTitleH + 2;
    } else if (legendPos === "right") {
      lx = plot.x + plot.w + rightAxisW + 10;
      ly = plot.y + (plot.h - legendMetrics.height) / 2;
    } else {
      const c = insideLegendCoords(legendPos, plot, legendMetrics, spec.legend?.inset ?? 6);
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
    stacked,
    categories: spec.categories,
    categoryLabels,
    categoryRichLabels,
    categoryCenters,
    barSeriesMeta,
    lineSeriesMeta,
    barValues: spec.bars.map((b) => b.values),
    lineValues: spec.lines.map((l) => l.values),
    barSegs,
    lineSeries,
    linePoints,
    zeroLineNode,
    legend,
    defsNodes,
    headerNodes,
    underlayNodes,
    overlayNodes,
    footerNodes,
  };
}

export function renderKiceCombo(spec: KiceComboSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const layout = computeKiceComboLayout(spec, defs, embedded);
  const body: SvgChild[] = [...layout.underlayNodes];

  const barNodes: SvgElement[] = [];
  for (const seg of layout.barSegs) {
    const h = Math.abs(seg.p1 - seg.p0);
    if (h === 0) continue;
    barNodes.push(
      el("rect", {
        x: seg.x,
        y: Math.min(seg.p0, seg.p1),
        width: seg.width,
        height: h,
        fill: seg.fill,
        stroke: seg.stroke,
        "stroke-width": seg.strokeWidth,
      }),
    );
  }
  body.push(el("g", { class: "kc-bars" }, barNodes));

  if (layout.zeroLineNode) body.push(layout.zeroLineNode);

  const lineNodes: SvgElement[] = [];
  for (const ls of layout.lineSeries) {
    if (ls.pathD) {
      lineNodes.push(
        el("path", {
          d: ls.pathD,
          fill: "none",
          stroke: layout.theme.ink,
          "stroke-width": layout.theme.stroke.dataLine,
          "stroke-dasharray": lineDashArray(ls.lineStyle),
          "stroke-linejoin": "round",
        }),
      );
    }
    if (ls.marker !== "none") {
      for (const pt of ls.points) {
        const mk = renderMarker(ls.marker, pt.x, pt.y, ls.markerRadius, layout.theme);
        if (mk) lineNodes.push(mk);
      }
    }
  }
  body.push(el("g", { class: "kc-lines" }, lineNodes));
  body.push(...layout.overlayNodes);

  if (layout.legend) {
    const children: SvgElement[] = [];
    if (layout.legend.frameNode) children.push(layout.legend.frameNode);
    for (const item of layout.legend.items) children.push(...item.nodes);
    body.push(el("g", { class: "kc-legend" }, children));
  }

  return {
    node: buildKiceDocument({ width: layout.width, height: layout.height, spec, theme: layout.theme, defs, body, embedded }),
    width: layout.width,
    height: layout.height,
  };
}

function measureTextWidthSafe(s: string, fs: number): number {
  return s.length * fs * 0.72;
}
