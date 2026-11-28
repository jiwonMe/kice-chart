/**
 * kice-phase: Phase Equilibrium / Phase Boundary Diagram (T vs P)
 * Covers KICE reference: 상평형·상 경계 (16 refs, e.g. 2027-CSAT-chem2-Q10-F01)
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
  resolveTicks,
  type PlotRect,
} from "../core/frame";
import { lineDashArray, renderMarker, type KiceLineStyle, type KiceMarkerShape } from "../core/patterns";
import { extent, niceDomain, scaleLinear, scaleLog } from "../core/scale";
import { DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, richText, stripMarkup } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KicePhaseSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export interface KicePhaseCurveLayout {
  ci: number;
  key: string;
  label: string;
  richLabel: string;
  pathD: string;
  length: number;
  midX: number;
  midY: number;
  strokeWidth: number;
  lineStyle: KiceLineStyle;
  dashArray: string | undefined;
}

export interface KicePhaseRegionLayout {
  ri: number;
  key: string;
  text: string;
  px: number;
  py: number;
  node: SvgElement;
}

export interface KicePhasePointLayout {
  pi: number;
  key: string;
  dataX: number;
  dataY: number;
  px: number;
  py: number;
  shape: KiceMarkerShape;
  label: string;
  richLabel: string;
  formattedX: string;
  richX: string;
  formattedY: string;
  richY: string;
  markerNode: SvgElement | null;
  labelNode: SvgElement | null;
}

export interface KicePhaseLayout {
  spec: KicePhaseSpec;
  theme: KiceTheme;
  width: number;
  height: number;
  plot: PlotRect;
  xAxisTitle: string;
  yAxisTitle: string;
  curves: KicePhaseCurveLayout[];
  regions: KicePhaseRegionLayout[];
  points: KicePhasePointLayout[];
  defsNodes: SvgElement[];
  headerNodes: SvgChild[];
  underlayNodes: SvgChild[];
  overlayNodes: SvgChild[];
  footerNodes: SvgChild[];
}

function smoothCurve(pts: readonly { x: number; y: number }[]): { d: string; length: number } {
  if (pts.length === 0) return { d: "", length: 0 };
  if (pts.length === 1) return { d: `M ${n(pts[0].x)} ${n(pts[0].y)}`, length: 0 };
  if (pts.length === 2) {
    return {
      d: `M ${n(pts[0].x)} ${n(pts[0].y)} L ${n(pts[1].x)} ${n(pts[1].y)}`,
      length: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
    };
  }
  const out = [`M ${n(pts[0].x)} ${n(pts[0].y)}`];
  let len = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    out.push(`C ${n(c1x)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(p2.x)} ${n(p2.y)}`);
    len += Math.hypot(p2.x - p1.x, p2.y - p1.y) * 1.04;
  }
  return { d: out.join(" "), length: len };
}

export function computeKicePhaseLayout(spec: KicePhaseSpec, defs = new DefsRegistry(), embedded = false): KicePhaseLayout {
  const theme = resolveKiceTheme(spec.theme);
  const frame = spec.frame ?? "axes";
  const pad = spec.padding ?? 8;
  const W = spec.width ?? 290;
  const chrome = measureChrome(spec, theme);

  const allX = spec.curves.flatMap((c) => c.points.map((p) => p[0]));
  const allY = spec.curves.flatMap((c) => c.points.map((p) => p[1]));

  const xDom: [number, number] = spec.xAxis?.domain ?? niceDomain(...extent(allX), 4, { zero: spec.xAxis?.zero ?? true });
  const yDom: [number, number] = spec.yAxis?.domain ?? niceDomain(...extent(allY), 4, { zero: spec.yAxis?.zero ?? true });

  const yDummy = spec.yAxis?.scale === "log" ? scaleLog(yDom, [100, 0]) : scaleLinear(yDom, [100, 0]);
  const yTicks = resolveTicks(yDummy, spec.yAxis, 4);
  const xDummy = spec.xAxis?.scale === "log" ? scaleLog(xDom, [0, 100]) : scaleLinear(xDom, [0, 100]);
  const xTicks = resolveTicks(xDummy, spec.xAxis, 4);

  const leftM = pad + measureYAxisMargin(yTicks, spec.yAxis, theme);
  const rightM = pad + 18;
  const topM = pad + chrome.topTitleH + (spec.yAxis?.label && spec.yAxis.verticalStack === false ? Math.max(22, theme.fontSize.axisLabel * 1.2) : 16);
  const bottomM =
    pad +
    (spec.xAxis?.hideLabels ? 8 : Math.max(22, theme.fontSize.tick * 1.25)) +
    (spec.xAxis?.label ? Math.max(20, theme.fontSize.axisLabel * 1.15) : 0) +
    chrome.bottomFooterH;
  const H = spec.height ?? Math.round(topM + 150 + bottomM);

  const plot: PlotRect = {
    x: leftM,
    y: topM,
    w: Math.max(80, W - leftM - rightM),
    h: Math.max(70, H - topM - bottomM),
  };

  const xScale = spec.xAxis?.scale === "log" ? scaleLog(xDom, [plot.x, plot.x + plot.w]) : scaleLinear(xDom, [plot.x, plot.x + plot.w]);
  const yScale = spec.yAxis?.scale === "log" ? scaleLog(yDom, [plot.y + plot.h, plot.y]) : scaleLinear(yDom, [plot.y + plot.h, plot.y]);
  const xToPx = (x: number | string) => xScale(Number(x));
  const yToPx = (y: number) => yScale(y);

  const yRendered = renderNumericYAxis({ scale: yScale, ticks: yTicks, axis: spec.yAxis, side: "left", plot, frame, theme, defs });
  const xRendered = renderNumericXAxis({ scale: xScale, ticks: xTicks, axis: spec.xAxis, plot, frame, theme, defs });

  const underlayNodes: SvgChild[] = [
    ...renderAnnotationsUnder(spec.annotations, { plotX: plot.x, plotY: plot.y, plotW: plot.w, plotH: plot.h, xToPx, yToPx, theme, defs }),
    el("g", { class: "kc-grid" }, [...yRendered.grid, ...xRendered.grid]),
  ];

  const defaultCurveNames = ["승화 곡선", "융해 곡선", "증기 압력 곡선"];
  const curves: KicePhaseCurveLayout[] = [];
  spec.curves.forEach((c, ci) => {
    const pts = c.points.map(([x, y]) => ({ x: xScale(x), y: yScale(y) })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (pts.length < 2) return;
    const { d, length } = smoothCurve(pts);
    const mid = pts[Math.floor(pts.length / 2)];
    const richLabel = c.label ?? defaultCurveNames[ci] ?? `상 경계 ${ci + 1}`;
    curves.push({
      ci,
      key: `pc-${ci}`,
      label: stripMarkup(richLabel),
      richLabel,
      pathD: d,
      length,
      midX: mid.x,
      midY: mid.y,
      strokeWidth: c.strokeWidth ?? theme.stroke.dataLine + 0.2,
      lineStyle: c.lineStyle ?? "solid",
      dashArray: lineDashArray(c.lineStyle),
    });
  });

  const regions: KicePhaseRegionLayout[] = (spec.regions ?? []).map((r, ri) => {
    const px = xScale(r.x);
    const py = yScale(r.y);
    return {
      ri,
      key: `pr-${ri}`,
      text: r.text,
      px,
      py,
      node: richText(r.text, {
        x: px,
        y: py,
        anchor: "middle",
        size: theme.fontSize.dataLabel,
        voice: r.voice ?? "gothic",
        theme,
      }),
    };
  });

  const symLookup = (val: number, ticks?: (number | { value: number; label: string })[]) => {
    for (const t of ticks ?? []) {
      if (typeof t === "object" && Math.abs(t.value - val) <= 1e-6) return t.label;
    }
    return formatKiceNumber(Math.round(val * 1000) / 1000);
  };

  const points: KicePhasePointLayout[] = (spec.points ?? []).map((pt, pi) => {
    const px = xScale(pt.x);
    const py = yScale(pt.y);
    const shape: KiceMarkerShape = pt.marker ?? "circle";
    const markerNode = renderMarker(shape, px, py, 3.6, theme);
    let labelNode: SvgElement | null = null;
    if (pt.label) {
      const [dx, dy] = pt.labelOffset ?? [8, -8];
      labelNode = richText(pt.label, {
        x: px + dx,
        y: py + dy,
        anchor: dx > 3 ? "start" : dx < -3 ? "end" : "middle",
        size: theme.fontSize.dataLabel,
        voice: pt.voice,
        theme,
      });
    }
    const richX = symLookup(pt.x, spec.xAxis?.ticks);
    const richY = symLookup(pt.y, spec.yAxis?.ticks);
    const richLabel = pt.label ?? `상태점 ${pi + 1}`;
    return {
      pi,
      key: `pp-${pi}`,
      dataX: pt.x,
      dataY: pt.y,
      px,
      py,
      shape,
      label: stripMarkup(richLabel),
      richLabel,
      formattedX: stripMarkup(richX),
      richX,
      formattedY: stripMarkup(richY),
      richY,
      markerNode,
      labelNode,
    };
  });

  const overlayNodes: SvgChild[] = [];
  const border = renderPlotBorder(plot, frame, theme);
  if (border) overlayNodes.push(border);
  overlayNodes.push(el("g", { class: "kc-axes" }, [...yRendered.axis, ...xRendered.axis]));
  overlayNodes.push(
    ...renderAnnotationsOver(spec.annotations, { plotX: plot.x, plotY: plot.y, plotW: plot.w, plotH: plot.h, xToPx, yToPx, theme, defs }),
  );

  const { header: headerNodes, footer: footerNodes } = buildKiceChromeNodes({ width: W, height: H, spec, theme, embedded });
  const defsNodes = (defs.toElement()?.children ?? []) as SvgElement[];

  return {
    spec,
    theme,
    width: W,
    height: H,
    plot,
    xAxisTitle: spec.xAxis?.label ? spec.xAxis.label.replace(/[\t\n]+/g, " ").trim() : "온도",
    yAxisTitle: spec.yAxis?.label ? spec.yAxis.label.replace(/[\t\n]+/g, " ").trim() : "압력",
    curves,
    regions,
    points,
    defsNodes,
    headerNodes,
    underlayNodes,
    overlayNodes,
    footerNodes,
  };
}

export function renderKicePhase(spec: KicePhaseSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const layout = computeKicePhaseLayout(spec, defs, embedded);
  const body: SvgChild[] = [...layout.underlayNodes];

  body.push(
    el(
      "g",
      { class: "kc-phase-curves" },
      layout.curves.map((c) =>
        el("path", {
          d: c.pathD,
          fill: "none",
          stroke: layout.theme.ink,
          "stroke-width": c.strokeWidth,
          "stroke-dasharray": c.dashArray,
          "stroke-linecap": "round",
        }),
      ),
    ),
  );

  if (layout.regions.length > 0) {
    body.push(el("g", { class: "kc-phase-regions" }, layout.regions.map((r) => r.node)));
  }

  if (layout.points.length > 0) {
    const ptNodes: SvgElement[] = [];
    for (const p of layout.points) {
      if (p.markerNode) ptNodes.push(p.markerNode);
      if (p.labelNode) ptNodes.push(p.labelNode);
    }
    body.push(el("g", { class: "kc-phase-points" }, ptNodes));
  }

  body.push(...layout.overlayNodes);

  return {
    node: buildKiceDocument({ width: layout.width, height: layout.height, spec, theme: layout.theme, defs, body, embedded }),
    width: layout.width,
    height: layout.height,
  };
}
