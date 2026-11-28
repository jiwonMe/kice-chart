/**
 * kice-polarity-strip: Age-Distance Graph + Synchronized Geomagnetic Polarity Strip
 * Covers KICE reference: 연령축 줄무늬 구간 (2 refs, e.g. 2026-JUN-earth1-Q09-F01)
 */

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
import { lineDashArray, registerArrowMarker, registerStartArrowMarker } from "../core/patterns";
import { extent, niceDomain, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { renderCircledJamo, richText, verticalStackText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KicePolarityStripSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKicePolarityStrip(spec: KicePolarityStripSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const frame = spec.frame ?? "box";
  const pad = spec.padding ?? 8;
  const W = spec.width ?? 360;
  const chrome = measureChrome(spec, theme);

  const normalized = spec.series.map((s) => ({
    ...s,
    pts: (s.points ?? [])
      .filter((p): p is NonNullable<typeof p> => p !== null)
      .map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : p)),
  }));
  const allX = normalized.flatMap((s) => s.pts.map((p) => p.x));
  const allY = [...normalized.flatMap((s) => s.pts.map((p) => p.y)), ...spec.polarity.flatMap((p) => [p.from, p.to])];

  const xDom: [number, number] = spec.xAxis?.domain ?? niceDomain(...extent(allX), 4, { zero: true });
  const yDom: [number, number] = spec.yAxis?.domain ?? extent(allY);

  const yTicks = resolveTicks(scaleLinear(yDom, [100, 0]), spec.yAxis, 4);
  const xTicks = resolveTicks(scaleLinear(xDom, [0, 100]), spec.xAxis, 4);

  const hasBadges = Boolean(spec.highlights?.some((h) => h.badge));
  const stripW = 14;
  const stripGap = 12;
  const stripLabelW = spec.stripLabel ? 26 : 0;

  const leftM = pad + measureYAxisMargin(yTicks, spec.yAxis, theme);
  const rightM = pad + stripGap + stripW + stripLabelW + 6;
  const topM = pad + chrome.topTitleH + (hasBadges ? 24 : 8);
  const bottomM = pad + 22 + (spec.xAxis?.label ? 22 : 0) + chrome.bottomFooterH;
  const H = spec.height ?? Math.round(topM + 175 + bottomM);
  const plot: PlotRect = {
    x: leftM,
    y: topM,
    w: Math.max(100, W - leftM - rightM),
    h: Math.max(90, H - topM - bottomM),
  };

  const xScale = scaleLinear(xDom, [plot.x, plot.x + plot.w]);
  const yScale = scaleLinear(yDom, [plot.y + plot.h, plot.y]);
  const stripX = Math.round(plot.x + plot.w) + stripGap;
  const arrowEnd = registerArrowMarker(defs, theme);
  const arrowStart = registerStartArrowMarker(defs, theme);

  const body: SvgChild[] = [];

  // Vertical gray highlight columns + top circled badges (㉠, ㉡)
  if (spec.highlights?.length) {
    const hiNodes: SvgElement[] = [];
    for (const h of spec.highlights) {
      const cx = xScale(h.x);
      const hw = h.width ?? 6;
      hiNodes.push(
        el("rect", {
          x: cx - hw / 2,
          y: plot.y,
          width: hw,
          height: plot.h,
          fill: "#B8B8B8",
          stroke: "none",
        }),
      );
      if (h.badge) {
        const badge = renderCircledJamo(h.badge, cx, plot.y - 13, theme.fontSize.dataLabel, theme);
        if (badge) hiNodes.push(badge);
        else hiNodes.push(richText(h.badge, { x: cx, y: plot.y - 13, anchor: "middle", size: theme.fontSize.dataLabel, theme }));
      }
    }
    body.push(el("g", { class: "kc-polarity-highlights" }, hiNodes));
  }

  // Age-distance curves
  const curveNodes: SvgElement[] = [];
  for (const s of normalized) {
    const pts = s.pts.map((p) => ({ x: xScale(p.x), y: yScale(p.y) }));
    if (pts.length > 1) {
      const d = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${n(p.x)} ${n(p.y)}`).join(" ");
      curveNodes.push(
        el("path", {
          d,
          fill: "none",
          stroke: theme.ink,
          "stroke-width": s.strokeWidth ?? theme.stroke.dataLine,
          "stroke-dasharray": lineDashArray(s.lineStyle),
        }),
      );
    }
    if (s.directLabel && pts.length > 0) {
      const p = pts[Math.max(0, pts.length - 2)];
      curveNodes.push(
        richText(s.label, {
          x: p.x + (s.directLabel === "start" ? -12 : 10),
          y: p.y - 4,
          anchor: "middle",
          size: theme.fontSize.dataLabel,
          theme,
          halo: true,
        }),
      );
    }
  }
  body.push(el("g", { class: "kc-polarity-curves" }, curveNodes));

  // Optional horizontal correlation lines extending to the polarity strip + double-headed age span (ⓐ)
  if (spec.ageSpan) {
    const y1 = crisp(yScale(spec.ageSpan.fromAge));
    const y2 = crisp(yScale(spec.ageSpan.toAge));
    const sx = crisp(xScale(spec.ageSpan.x));
    const spanNodes: SvgElement[] = [
      el("line", { x1: plot.x, y1, x2: stripX, y2: y1, stroke: theme.ink, "stroke-width": 0.72, "stroke-dasharray": "3 2" }),
      el("line", { x1: plot.x, y1: y2, x2: stripX, y2: y2, stroke: theme.ink, "stroke-width": 0.72, "stroke-dasharray": "3 2" }),
      el("line", {
        x1: sx,
        y1: y2 + 2,
        x2: sx,
        y2: y1 - 2,
        stroke: theme.ink,
        "stroke-width": 0.9,
        "marker-start": `url(#${arrowStart})`,
        "marker-end": `url(#${arrowEnd})`,
      }),
    ];
    if (spec.ageSpan.label) {
      const badge = renderCircledJamo(spec.ageSpan.label, sx + 14, (y1 + y2) / 2, theme.fontSize.dataLabel - 1, theme);
      if (badge) spanNodes.push(badge);
      else spanNodes.push(richText(spec.ageSpan.label, { x: sx + 12, y: (y1 + y2) / 2, anchor: "start", size: theme.fontSize.dataLabel, theme }));
    }
    body.push(el("g", { class: "kc-polarity-span" }, spanNodes));
  }

  // Synchronized black-and-white geomagnetic polarity strip
  const stripNodes: SvgElement[] = [];
  for (const iv of spec.polarity) {
    const py0 = Math.max(plot.y, Math.min(plot.y + plot.h, yScale(iv.to)));
    const py1 = Math.max(plot.y, Math.min(plot.y + plot.h, yScale(iv.from)));
    stripNodes.push(
      el("rect", {
        x: crisp(stripX),
        y: py0,
        width: stripW,
        height: Math.max(0.5, py1 - py0),
        fill: iv.normal ? theme.ink : theme.paper,
        stroke: "none",
      }),
    );
  }
  stripNodes.push(
    el("rect", {
      x: crisp(stripX),
      y: crisp(plot.y),
      width: stripW,
      height: Math.round(plot.h),
      fill: "none",
      stroke: theme.ink,
      "stroke-width": theme.stroke.frame,
    }),
  );
  if (spec.stripLabel) {
    stripNodes.push(
      verticalStackText(spec.stripLabel, {
        x: stripX + stripW + 15,
        cy: plot.y + plot.h / 2,
        size: theme.fontSize.axisLabel - 1,
        voice: "gothic",
        theme,
      }),
    );
  }
  body.push(el("g", { class: "kc-polarity-strip" }, stripNodes));

  // Plot frame & axes
  const yRendered = renderNumericYAxis({ scale: yScale, ticks: yTicks, axis: spec.yAxis, side: "left", plot, frame, theme, defs });
  const xRendered = renderNumericXAxis({ scale: xScale, ticks: xTicks, axis: spec.xAxis, plot, frame, theme, defs });
  const border = renderPlotBorder(plot, frame, theme);
  if (border) body.push(border);
  body.push(el("g", { class: "kc-axes" }, [...yRendered.axis, ...xRendered.axis]));

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
