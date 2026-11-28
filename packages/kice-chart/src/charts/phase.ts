/**
 * kice-phase: Phase Equilibrium / Phase Boundary Diagram (T vs P)
 * Covers KICE reference: 상평형·상 경계 (16 refs, e.g. 2027-CSAT-chem2-Q10-F01)
 */

import { renderAnnotationsOver, renderAnnotationsUnder } from "../core/annotations";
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
import { lineDashArray, renderMarker } from "../core/patterns";
import { extent, niceDomain, scaleLinear, scaleLog } from "../core/scale";
import { DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KicePhaseSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

function smoothCurve(pts: readonly { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${n(pts[0].x)} ${n(pts[0].y)}`;
  if (pts.length === 2) return `M ${n(pts[0].x)} ${n(pts[0].y)} L ${n(pts[1].x)} ${n(pts[1].y)}`;
  const out = [`M ${n(pts[0].x)} ${n(pts[0].y)}`];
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
  }
  return out.join(" ");
}

export function renderKicePhase(spec: KicePhaseSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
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
  const topM = pad + chrome.topTitleH + (spec.yAxis?.label && spec.yAxis.verticalStack === false ? 22 : 16);
  const bottomM = pad + (spec.xAxis?.hideLabels ? 8 : 22) + (spec.xAxis?.label ? 20 : 0) + chrome.bottomFooterH;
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

  const body: SvgChild[] = [];
  body.push(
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

  const yRendered = renderNumericYAxis({ scale: yScale, ticks: yTicks, axis: spec.yAxis, side: "left", plot, frame, theme, defs });
  const xRendered = renderNumericXAxis({ scale: xScale, ticks: xTicks, axis: spec.xAxis, plot, frame, theme, defs });
  body.push(el("g", { class: "kc-grid" }, [...yRendered.grid, ...xRendered.grid]));

  // Phase boundary curves
  const curveNodes: SvgElement[] = [];
  for (const c of spec.curves) {
    const pts = c.points.map(([x, y]) => ({ x: xScale(x), y: yScale(y) })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (pts.length < 2) continue;
    curveNodes.push(
      el("path", {
        d: smoothCurve(pts),
        fill: "none",
        stroke: theme.ink,
        "stroke-width": c.strokeWidth ?? theme.stroke.dataLine + 0.2,
        "stroke-dasharray": lineDashArray(c.lineStyle),
        "stroke-linecap": "round",
      }),
    );
  }
  body.push(el("g", { class: "kc-phase-curves" }, curveNodes));

  // Region labels (고체, 액체, 기체)
  if (spec.regions?.length) {
    body.push(
      el(
        "g",
        { class: "kc-phase-regions" },
        spec.regions.map((r) =>
          richText(r.text, {
            x: xScale(r.x),
            y: yScale(r.y),
            anchor: "middle",
            size: theme.fontSize.dataLabel,
            voice: r.voice ?? "gothic",
            theme,
          }),
        ),
      ),
    );
  }

  // Highlighted state points
  if (spec.points?.length) {
    const ptNodes: SvgElement[] = [];
    for (const pt of spec.points) {
      const px = xScale(pt.x);
      const py = yScale(pt.y);
      const mk = renderMarker(pt.marker ?? "circle", px, py, 3.2, theme);
      if (mk) ptNodes.push(mk);
      if (pt.label) {
        const [dx, dy] = pt.labelOffset ?? [8, -8];
        ptNodes.push(
          richText(pt.label, {
            x: px + dx,
            y: py + dy,
            anchor: dx > 3 ? "start" : dx < -3 ? "end" : "middle",
            size: theme.fontSize.dataLabel,
            voice: pt.voice,
            theme,
          }),
        );
      }
    }
    body.push(el("g", { class: "kc-phase-points" }, ptNodes));
  }

  const border = renderPlotBorder(plot, frame, theme);
  if (border) body.push(border);
  body.push(el("g", { class: "kc-axes" }, [...yRendered.axis, ...xRendered.axis]));
  body.push(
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

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
