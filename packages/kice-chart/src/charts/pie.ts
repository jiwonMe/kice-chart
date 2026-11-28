import { buildKiceChromeNodes, buildKiceDocument, measureChrome, renderUnitBox } from "../core/frame";
import { computeLegendBoxLayout, insideLegendCoords, measureLegendBox, type LegendBoxLayout } from "../core/legend";
import { DEFAULT_BAR_FILLS, resolveFill } from "../core/patterns";
import { DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, measureText, stripMarkup } from "../core/text";
import { resolveKiceTheme, type KiceFontVoice, type KiceTheme } from "../core/theme";
import type { KiceLegendItem, KicePiePlateSpec, KicePiePlot, KicePieSlice, KicePieSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";
import { annularArcPath, polar, sectors, wallPaths } from "./pie/geometry";
import { labelBlock, sliceLabel } from "./pie/labels";

export interface KicePieSliceLayout {
  key: string;
  pi: number;
  outer: boolean;
  sliceIndex: number;
  cx: number;
  cy: number;
  rIn: number;
  rOut: number;
  explode: number;
  plotStartDeg: number;
  relStartDeg: number;
  relEndDeg: number;
  relMidDeg: number;
  startDeg: number;
  endDeg: number;
  midDeg: number;
  depth: number;
  hasOuterWall: boolean;
  hasInnerWall: boolean;
  fill: string;
  stroke: string;
  strokeWidth: number;
  value: number;
  ringTotal: number;
  pct: number;
  label: string;
  richLabel: string;
  labelVoice: KiceFontVoice;
  plotTitle: string;
  plotRichTitle: string;
  plotTitleVoice: KiceFontVoice;
  outside: boolean;
  labelNodes: SvgElement[];
  legendIndex: number | null;
}

export interface KicePiePlotLayout {
  pi: number;
  cx: number;
  cy: number;
  radius: number;
  hole: number;
  startDeg: number;
  depth: number;
  hasDoubleRing: boolean;
  slices: KicePieSliceLayout[];
  rimNodes: SvgElement[];
  chromeLabelNodes: SvgElement[];
}

export interface KicePieLayout {
  spec: KicePieSpec | KicePiePlateSpec;
  theme: KiceTheme;
  width: number;
  height: number;
  unit: string;
  ruleNodes: SvgElement[];
  unitBoxNode: SvgElement | null;
  plots: KicePiePlotLayout[];
  allSlices: KicePieSliceLayout[];
  legend: LegendBoxLayout | null;
  legendLabels: string[];
  legendFills: string[];
  defsNodes: SvgElement[];
  headerNodes: SvgChild[];
  footerNodes: SvgChild[];
}

function normalizeRich(s: string): string {
  return s.replace(/[\t\n]+/g, " ").replace(/\s+/g, " ").trim();
}

function cleanPlain(s: string): string {
  return stripMarkup(normalizeRich(s));
}

function extractUnitFromBox(unitBox?: string): string {
  if (!unitBox) return "";
  const m = /단위\s*:\s*(.+)$/.exec(cleanPlain(unitBox));
  return m ? m[1].trim() : "";
}

function isPureNumericOrPct(s: string): boolean {
  const t = cleanPlain(s);
  return t.length === 0 || /^[-−+.,\d\s%]+$/.test(t);
}

function buildPlotLayout(
  plot: KicePiePlot,
  pi: number,
  cx: number,
  cy: number,
  radius: number,
  spec: KicePieSpec | KicePiePlateSpec,
  theme: KiceTheme,
  defs: DefsRegistry,
  legendMeta: { label: string; richLabel: string; fill: string }[],
  legendVoice: KiceFontVoice,
): KicePiePlotLayout {
  const slicesOut: KicePieSliceLayout[] = [];
  const rimNodes: SvgElement[] = [];
  const chromeLabelNodes: SvgElement[] = [];

  const hole = radius * (plot.innerRadiusRatio ?? 0);
  const hasDoubleRing = Boolean(plot.outerSlices?.length);
  const boundary = hasDoubleRing ? radius * (plot.ringBoundaryRatio ?? 0.57) : radius;
  const startDeg = (plot.startAngle ?? 0) % 360;
  const depth = plot.depth ?? 0;

  const rawPlotHeading = plot.heading ?? plot.below ?? plot.tag ?? "";
  const plotRichTitle = rawPlotHeading ? normalizeRich(rawPlotHeading) : "";
  const plotTitle = rawPlotHeading ? cleanPlain(rawPlotHeading) : "";
  const plotTitleVoice: KiceFontVoice =
    plot.heading
      ? (spec.labelVoices?.heading ?? (/^\([가-힣A-Za-z0-9]+\)$/.test(plotRichTitle) ? "serif" : "gothic"))
      : plot.below
        ? (spec.labelVoices?.below ?? theme.defaultVoice)
        : "serif";

  const collectRing = (ringSlices: KicePieSlice[], ri: number, ro: number, outer: boolean) => {
    const ringTotal = ringSlices.reduce((sum, s) => sum + (s.value > 0 ? s.value : 0), 0);
    for (const { slice, index, start: a, end: b, mid } of sectors(ringSlices, startDeg)) {
      const explode = slice.explode ?? 0;
      const { x, y } = polar(cx, cy, explode, mid);
      const fill = resolveFill(slice.fill ?? (outer ? "solid-white" : DEFAULT_BAR_FILLS[index % DEFAULT_BAR_FILLS.length]), defs, theme);

      const text =
        slice.displayValue ??
        [slice.label, spec.showValues !== false && !outer ? formatKiceNumber(slice.value) : ""].filter(Boolean).join("\n");
      const chord = (ri + ro) * Math.sin((Math.min(160, b - a) * Math.PI) / 360);
      const outside =
        slice.outside ??
        (!slice.labelAt &&
          (outer
            ? b - a < 38 || chord < Math.max(...text.split("\n").map((l) => measureText(l, theme.fontSize.dataLabel))) * 0.72
            : b - a < 26 || ro - ri < 22));
      const labelNodes = sliceLabel(slice, text, x, y, ri, ro, mid, outside, theme, outer, fill, spec.labelVoices?.slice);

      // Match slice to shared legend item (by label, then by resolved fill, then by index)
      const slicePlain = cleanPlain(slice.label);
      let legendIndex: number | null = null;
      if (legendMeta.length > 0) {
        const byLabel = slicePlain ? legendMeta.findIndex((it) => it.label === slicePlain) : -1;
        if (byLabel >= 0) {
          legendIndex = byLabel;
        } else {
          const byFill = legendMeta.findIndex((it) => it.fill === fill);
          if (byFill >= 0) legendIndex = byFill;
          else if (!outer && index < legendMeta.length) legendIndex = index;
        }
      }

      const useLegendName = legendIndex !== null && isPureNumericOrPct(slice.label);
      const richLabel = useLegendName
        ? legendMeta[legendIndex!].richLabel
        : normalizeRich(slice.label || slice.displayValue || (legendIndex !== null ? legendMeta[legendIndex].richLabel : `항목 ${index + 1}`));
      const plainLabel = cleanPlain(richLabel);
      const labelVoice: KiceFontVoice = useLegendName
        ? legendVoice
        : slice.labelVoice ?? spec.labelVoices?.slice ?? (outer ? "gothic" : theme.defaultVoice);

      slicesOut.push({
        key: `${pi}|${outer ? "O" : "I"}|${index}`,
        pi,
        outer,
        sliceIndex: index,
        cx,
        cy,
        rIn: ri,
        rOut: ro,
        explode,
        plotStartDeg: startDeg,
        relStartDeg: a - startDeg,
        relEndDeg: b - startDeg,
        relMidDeg: mid - startDeg,
        startDeg: a,
        endDeg: b,
        midDeg: mid,
        depth,
        hasOuterWall: depth > 0 && ro === radius,
        hasInnerWall: depth > 0 && ri > 0 && ri === hole,
        fill,
        stroke: theme.ink,
        strokeWidth: theme.stroke.frame,
        value: slice.value,
        ringTotal,
        pct: ringTotal > 0 ? (slice.value / ringTotal) * 100 : 0,
        label: plainLabel,
        richLabel,
        labelVoice,
        plotTitle,
        plotRichTitle,
        plotTitleVoice,
        outside,
        labelNodes,
        legendIndex,
      });
    }
  };

  if (plot.outerSlices) collectRing(plot.outerSlices, boundary, radius, true);
  collectRing(plot.slices, hole, boundary, false);

  if (plot.outlineWidth) {
    rimNodes.push(el("circle", { cx, cy, r: radius, fill: "none", stroke: theme.ink, "stroke-width": plot.outlineWidth }));
  }
  for (let i = 0; i < (plot.divisions ?? 0); i++) {
    const angle = startDeg + (i * 360) / plot.divisions!;
    const a = polar(cx, cy, radius, angle);
    const b = polar(cx, cy, radius * 0.9, angle);
    rimNodes.push(el("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: theme.ink, "stroke-width": plot.outlineWidth ?? theme.stroke.frame }));
  }

  if (plot.centerLabel && hole) {
    chromeLabelNodes.push(...labelBlock(plot.centerLabel, cx, cy, theme.fontSize.dataLabel, theme, spec.labelVoices?.center));
  }
  const gap = theme.fontSize.caption * 0.85;
  if (plot.tag) chromeLabelNodes.push(...labelBlock(plot.tag, cx - radius - gap, cy - radius + gap / 2, theme.fontSize.caption, theme));
  if (plot.heading) chromeLabelNodes.push(...labelBlock(plot.heading, cx, cy - radius - (plot.headingGap ?? gap), theme.fontSize.caption, theme, spec.labelVoices?.heading));
  if (plot.below) chromeLabelNodes.push(...labelBlock(plot.below, cx, cy + radius + depth + gap, theme.fontSize.caption, theme, spec.labelVoices?.below));

  return {
    pi,
    cx,
    cy,
    radius,
    hole,
    startDeg,
    depth,
    hasDoubleRing,
    slices: slicesOut,
    rimNodes,
    chromeLabelNodes,
  };
}

/**
 * Compute full KICE pie layout geometry and chrome AST without wrapping in `<svg>`.
 * Shared by both zero-dependency `renderKicePie` and interactive `<KicePieChart>`.
 */
export function computeKicePieLayout(spec: KicePieSpec | KicePiePlateSpec, defs = new DefsRegistry(), embedded = false): KicePieLayout {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const plots = "plots" in spec ? spec.plots : [spec];
  const chrome = measureChrome(spec, theme);
  const legendSpec = spec.legend;
  const position = legendSpec?.position ?? (legendSpec?.origin ? "top-left" : "none");
  const legendItems: KiceLegendItem[] =
    legendSpec?.items ?? plots[0].slices.map((s, i) => ({ label: s.label, fill: s.fill ?? DEFAULT_BAR_FILLS[i % DEFAULT_BAR_FILLS.length] }));
  const legendLayoutKind = legendSpec?.layout ?? (position === "bottom" || position === "top" ? "row" : "column");
  const metrics = measureLegendBox(legendItems, legendLayoutKind, theme, legendSpec?.swatchStyle, legendSpec);
  const reserve = !legendSpec?.origin && legendItems.length > 0;
  const w = spec.width ?? (plots[0].outerSlices ? 340 : 300) * plots.length;
  const top = pad + chrome.topTitleH + 18 + (reserve && position === "top" ? metrics.height + 10 : 0);
  const bottom = pad + 12 + chrome.bottomFooterH + (reserve && position === "bottom" ? metrics.height + 10 : 0);
  const availableW = w - 2 * pad - (reserve && position === "right" ? metrics.width + 10 : 0);
  const slot = availableW / plots.length;
  const radii = plots.map((plot) => {
    const widths = [...plot.slices, ...(plot.outerSlices ?? [])].filter((s) => s.outside).map((s) => measureText(s.label, theme.fontSize.dataLabel));
    const side = Math.min(82, Math.max(46, Math.ceil(Math.max(28, ...widths) + 18)));
    return plot.radius ?? Math.max(1, Math.min(126, slot / 2 - side));
  });
  const capGap = theme.fontSize.caption * 0.85;
  const above = (p: KicePiePlot, r: number) => r + (p.heading ? (p.headingGap ?? capGap) + theme.fontSize.caption / 2 : 0);
  const below = (p: KicePiePlot, r: number) => r + (p.depth ?? 0) + (p.below ? capGap + theme.fontSize.caption / 2 : 0);
  const autoCenterY = top + Math.max(...plots.map((p, i) => above(p, radii[i])));
  const h = spec.height ?? Math.ceil(Math.max(...plots.map((p, i) => (p.center?.[1] ?? autoCenterY) + below(p, radii[i]))) + bottom);

  const legendVoice: KiceFontVoice = legendSpec?.voice ?? "gothic";
  const legendMeta =
    position !== "none" && legendItems.length > 0
      ? legendItems.map((it, i) => ({
          label: cleanPlain(it.label),
          richLabel: normalizeRich(it.label),
          fill: resolveFill(it.fill, defs, theme, i),
        }))
      : [];

  const ruleNodes = (spec.rules ?? []).map(({ from, to }) =>
    el("line", { class: "kc-panel-rule", x1: from[0], y1: from[1], x2: to[0], y2: to[1], stroke: theme.ink, "stroke-width": theme.stroke.frame }),
  );

  let ringBottom = 0;
  const plotLayouts: KicePiePlotLayout[] = [];
  const allSlices: KicePieSliceLayout[] = [];
  plots.forEach((p, i) => {
    const [x, y] = p.center ?? [pad + slot * (i + 0.5), spec.height === undefined ? autoCenterY : (top + h - bottom) / 2];
    const r = p.radius ?? Math.max(1, Math.min(radii[i], (h - top - bottom) / 2));
    ringBottom = Math.max(ringBottom, y + r);
    const pl = buildPlotLayout(p, i, x, y, r, spec, theme, defs, legendMeta, legendVoice);
    plotLayouts.push(pl);
    allSlices.push(...pl.slices);
  });

  const unitBoxNode = spec.unitBox ? renderUnitBox(spec.unitBox, w - pad, ringBottom - 20, theme, "end") : null;

  let legend: LegendBoxLayout | null = null;
  if (position !== "none" && legendItems.length > 0) {
    const pos = legendSpec?.origin
      ? { x: legendSpec.origin[0], y: legendSpec.origin[1] }
      : position === "right"
        ? { x: w - pad - metrics.width, y: (h - metrics.height) / 2 }
        : position === "top" || position === "bottom"
          ? { x: (w - metrics.width) / 2, y: position === "top" ? pad + chrome.topTitleH : h - pad - chrome.bottomFooterH - metrics.height - 2 }
          : insideLegendCoords(position, { x: pad, y: pad + chrome.topTitleH, w: w - 2 * pad, h: h - 2 * pad - chrome.topTitleH - chrome.bottomFooterH }, metrics, legendSpec?.inset);
    legend = computeLegendBoxLayout({ ...legendSpec, ...pos, items: legendItems, layout: legendLayoutKind, theme, defs });
  }

  const { header: headerNodes, footer: footerNodes } = buildKiceChromeNodes({
    width: w,
    height: h,
    spec,
    theme,
    embedded,
  });

  const defsNodes = (defs.toElement()?.children ?? []) as SvgElement[];

  return {
    spec,
    theme,
    width: w,
    height: h,
    unit: extractUnitFromBox(spec.unitBox),
    ruleNodes,
    unitBoxNode,
    plots: plotLayouts,
    allSlices,
    legend,
    legendLabels: legendMeta.map((m) => m.label),
    legendFills: legendMeta.map((m) => m.fill),
    defsNodes,
    headerNodes,
    footerNodes,
  };
}

export function renderKicePie(spec: KicePieSpec | KicePiePlateSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const layout = computeKicePieLayout(spec, defs, embedded);
  const body: SvgChild[] = [...layout.ruleNodes];

  for (const pl of layout.plots) {
    const walls: SvgElement[] = [];
    const faces: SvgElement[] = [];
    const labels: SvgElement[] = [];

    for (const s of pl.slices) {
      const { x, y } = polar(s.cx, s.cy, s.explode, s.midDeg);
      const pen = { fill: s.fill, stroke: s.stroke, "stroke-width": s.strokeWidth, "stroke-linejoin": "round" };
      if (s.depth) {
        if (s.hasOuterWall) {
          for (const d of wallPaths(x, y, s.rOut, s.startDeg, s.endDeg, s.depth, false)) walls.push(el("path", { d, ...pen }));
        }
        if (s.hasInnerWall) {
          for (const d of wallPaths(x, y, s.rIn, s.startDeg, s.endDeg, s.depth, true)) walls.push(el("path", { d, ...pen }));
        }
      }
      faces.push(el("path", { d: annularArcPath(x, y, s.rIn, s.rOut, s.startDeg, s.endDeg), ...pen }));
      labels.push(...s.labelNodes);
    }

    faces.push(...pl.rimNodes);
    labels.push(...pl.chromeLabelNodes);
    body.push(el("g", { class: "kc-pie-plot" }, walls, el("g", { class: "kc-pie-slices" }, faces), el("g", { class: "kc-pie-labels" }, labels)));
  }

  if (layout.unitBoxNode) body.push(layout.unitBoxNode);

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
