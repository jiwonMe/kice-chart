import { buildKiceDocument, measureChrome, renderUnitBox } from "../core/frame";
import { insideLegendCoords, measureLegendBox, renderLegendBox } from "../core/legend";
import { DEFAULT_BAR_FILLS, resolveFill } from "../core/patterns";
import { DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, measureText } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KicePiePlateSpec, KicePiePlot, KicePieSlice, KicePieSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";
import { annularArcPath, polar, sectors, wallPaths } from "./pie/geometry";
import { labelBlock, sliceLabel } from "./pie/labels";

function drawPlot(plot: KicePiePlot, cx: number, cy: number, radius: number, spec: KicePieSpec | KicePiePlateSpec, theme: KiceTheme, defs: DefsRegistry) {
  const walls: SvgElement[] = [], faces: SvgElement[] = [], labels: SvgElement[] = [];
  const hole = radius * (plot.innerRadiusRatio ?? 0);
  const boundary = plot.outerSlices?.length ? radius * (plot.ringBoundaryRatio ?? 0.57) : radius;
  const start = (plot.startAngle ?? 0) % 360;
  const drawRing = (slices: KicePieSlice[], ri: number, ro: number, outer: boolean) => {
    for (const { slice, index, start: a, end: b, mid } of sectors(slices, start)) {
      const { x, y } = polar(cx, cy, slice.explode ?? 0, mid);
      const fill = resolveFill(slice.fill ?? (outer ? "solid-white" : DEFAULT_BAR_FILLS[index % DEFAULT_BAR_FILLS.length]), defs, theme);
      const pen = { fill, stroke: theme.ink, "stroke-width": theme.stroke.frame, "stroke-linejoin": "round" };
      if (plot.depth) {
        for (const [r, inside] of [[ro, false], [ri, true]] as const) {
          if (!r || (inside ? r !== hole : r !== radius)) continue;
          for (const d of wallPaths(x, y, r, a, b, plot.depth, inside)) walls.push(el("path", { d, ...pen }));
        }
      }
      faces.push(el("path", { d: annularArcPath(x, y, ri, ro, a, b), ...pen }));
      const text = slice.displayValue ?? [slice.label, spec.showValues !== false && !outer ? formatKiceNumber(slice.value) : ""].filter(Boolean).join("\n");
      const chord = (ri + ro) * Math.sin(Math.min(160, b - a) * Math.PI / 360);
      const outside = slice.outside ?? (!slice.labelAt && (outer ? b - a < 38 || chord < Math.max(...text.split("\n").map(l => measureText(l, theme.fontSize.dataLabel))) * 0.72 : b - a < 26 || ro - ri < 22));
      labels.push(...sliceLabel(slice, text, x, y, ri, ro, mid, outside, theme, outer, fill, spec.labelVoices?.slice));
    }
  };
  if (plot.outerSlices) drawRing(plot.outerSlices, boundary, radius, true);
  drawRing(plot.slices, hole, boundary, false);
  if (plot.outlineWidth) faces.push(el("circle", { cx, cy, r: radius, fill: "none", stroke: theme.ink, "stroke-width": plot.outlineWidth }));
  for (let i = 0; i < (plot.divisions ?? 0); i++) {
    const angle = start + i * 360 / plot.divisions!;
    const a = polar(cx, cy, radius, angle), b = polar(cx, cy, radius * 0.9, angle);
    faces.push(el("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: theme.ink, "stroke-width": plot.outlineWidth ?? theme.stroke.frame }));
  }
  if (plot.centerLabel && hole) labels.push(...labelBlock(plot.centerLabel, cx, cy, theme.fontSize.dataLabel, theme, spec.labelVoices?.center));
  const gap = theme.fontSize.caption * 0.85;
  if (plot.tag) labels.push(...labelBlock(plot.tag, cx - radius - gap, cy - radius + gap / 2, theme.fontSize.caption, theme));
  if (plot.heading) labels.push(...labelBlock(plot.heading, cx, cy - radius - (plot.headingGap ?? gap), theme.fontSize.caption, theme, spec.labelVoices?.heading));
  if (plot.below) labels.push(...labelBlock(plot.below, cx, cy + radius + (plot.depth ?? 0) + gap, theme.fontSize.caption, theme, spec.labelVoices?.below));
  return el("g", { class: "kc-pie-plot" }, walls, el("g", { class: "kc-pie-slices" }, faces), el("g", { class: "kc-pie-labels" }, labels));
}

export function renderKicePie(spec: KicePieSpec | KicePiePlateSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme), pad = spec.padding ?? 8;
  const plots = "plots" in spec ? spec.plots : [spec];
  const chrome = measureChrome(spec, theme);
  const legend = spec.legend, position = legend?.position ?? (legend?.origin ? "top-left" : "none");
  const items = legend?.items ?? plots[0].slices.map((s, i) => ({ label: s.label, fill: s.fill ?? DEFAULT_BAR_FILLS[i % DEFAULT_BAR_FILLS.length] }));
  const layout = legend?.layout ?? (position === "bottom" || position === "top" ? "row" : "column");
  const metrics = measureLegendBox(items, layout, theme, legend?.swatchStyle, legend);
  const reserve = !legend?.origin && items.length > 0;
  const w = spec.width ?? (plots[0].outerSlices ? 340 : 300) * plots.length;
  const top = pad + chrome.topTitleH + 18 + (reserve && position === "top" ? metrics.height + 10 : 0);
  const bottom = pad + 12 + chrome.bottomFooterH + (reserve && position === "bottom" ? metrics.height + 10 : 0);
  const availableW = w - 2 * pad - (reserve && position === "right" ? metrics.width + 10 : 0);
  const slot = availableW / plots.length;
  const radii = plots.map(plot => {
    const widths = [...plot.slices, ...(plot.outerSlices ?? [])].filter(s => s.outside).map(s => measureText(s.label, theme.fontSize.dataLabel));
    const side = Math.min(82, Math.max(46, Math.ceil(Math.max(28, ...widths) + 18)));
    return plot.radius ?? Math.max(1, Math.min(126, slot / 2 - side));
  });
  const capGap = theme.fontSize.caption * 0.85;
  const above = (p: KicePiePlot, r: number) => r + (p.heading ? (p.headingGap ?? capGap) + theme.fontSize.caption / 2 : 0);
  const below = (p: KicePiePlot, r: number) => r + (p.depth ?? 0) + (p.below ? capGap + theme.fontSize.caption / 2 : 0);
  const autoCenterY = top + Math.max(...plots.map((p, i) => above(p, radii[i])));
  const h = spec.height ?? Math.ceil(Math.max(...plots.map((p, i) => (p.center?.[1] ?? autoCenterY) + below(p, radii[i]))) + bottom);
  const body: SvgChild[] = (spec.rules ?? []).map(({ from, to }) => el("line", { class: "kc-panel-rule", x1: from[0], y1: from[1], x2: to[0], y2: to[1], stroke: theme.ink, "stroke-width": theme.stroke.frame }));
  let ringBottom = 0;
  plots.forEach((p, i) => {
    const [x, y] = p.center ?? [pad + slot * (i + 0.5), spec.height === undefined ? autoCenterY : (top + h - bottom) / 2];
    const r = p.radius ?? Math.max(1, Math.min(radii[i], (h - top - bottom) / 2));
    ringBottom = Math.max(ringBottom, y + r);
    body.push(drawPlot(p, x, y, r, spec, theme, defs));
  });
  if (spec.unitBox) body.push(renderUnitBox(spec.unitBox, w - pad, ringBottom - 20, theme, "end"));
  if (position !== "none" && items.length) {
    const p = legend?.origin ? { x: legend.origin[0], y: legend.origin[1] } : position === "right" ? { x: w - pad - metrics.width, y: (h - metrics.height) / 2 }
      : position === "top" || position === "bottom" ? { x: (w - metrics.width) / 2, y: position === "top" ? pad + chrome.topTitleH : h - pad - chrome.bottomFooterH - metrics.height - 2 }
      : insideLegendCoords(position, { x: pad, y: pad + chrome.topTitleH, w: w - 2 * pad, h: h - 2 * pad - chrome.topTitleH - chrome.bottomFooterH }, metrics, legend?.inset);
    const node = renderLegendBox({ ...legend, ...p, items, layout, theme, defs });
    if (node) body.push(node);
  }
  return { node: buildKiceDocument({ width: w, height: h, spec, theme, defs, body, embedded }), width: w, height: h };
}
