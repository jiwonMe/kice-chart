/**
 * kice-ts-diagram: Seawater Temperature–Salinity (T–S) Diagram with Physical Isopycnals
 * Covers KICE reference: 수온·염분도 (9 refs, e.g. 2023-SEP-earth1-Q03-F01)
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
import { DEFAULT_MARKER_SHAPES, lineDashArray, renderMarker, resolveFill } from "../core/patterns";
import { extent, niceDomain, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceTSDiagramSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

/**
 * UNESCO EOS-80 atmospheric seawater density anomaly sigma_t = rho(S, T) - 1000 (kg/m³).
 * Pure zero-dependency polynomial — accurate to < 0.005 kg/m³ across ocean T (0..35°C) & S (0..42 psu).
 */
export function seawaterSigmaT(salinityPsu: number, tempC: number): number {
  const t = tempC;
  const s = Math.max(0, salinityPsu);
  const rho0 =
    999.842594 +
    6.793952e-2 * t -
    9.09529e-3 * t * t +
    1.001685e-4 * t * t * t -
    1.120083e-6 * t * t * t * t +
    6.536332e-9 * t * t * t * t * t;
  const a = 0.824493 - 4.0899e-3 * t + 7.6438e-5 * t * t - 8.2467e-7 * t * t * t + 5.3875e-9 * t * t * t * t;
  const b = -5.72466e-3 + 1.0227e-4 * t - 1.6546e-6 * t * t;
  const c = 4.8314e-4;
  return rho0 + a * s + b * Math.pow(s, 1.5) + c * s * s - 1000;
}

/** Solve salinity S for a target sigma_t at temperature T via 5 Newton/bisection steps */
function salinityForSigmaT(targetSigma: number, tempC: number, sMin: number, sMax: number): number | null {
  let lo = sMin - 4;
  let hi = sMax + 4;
  if (seawaterSigmaT(lo, tempC) > targetSigma || seawaterSigmaT(hi, tempC) < targetSigma) return null;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (seawaterSigmaT(mid, tempC) < targetSigma) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function renderKiceTSDiagram(spec: KiceTSDiagramSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const frame = spec.frame ?? "box";
  const pad = spec.padding ?? 8;
  const W = spec.width ?? 310;
  const chrome = measureChrome(spec, theme);

  const allPts = spec.series.flatMap((s) => s.points);
  const xDom: [number, number] = spec.xAxis?.domain ?? niceDomain(...extent(allPts.map((p) => p.x)), 4, { zero: false });
  const yDom: [number, number] = spec.yAxis?.domain ?? niceDomain(...extent(allPts.map((p) => p.y)), 5, { zero: false });

  const yAxisSpec = { label: "수온\n(℃)", ...spec.yAxis };
  const xAxisSpec = { label: "염분(psu)", ...spec.xAxis };
  const yTicks = resolveTicks(scaleLinear(yDom, [100, 0]), yAxisSpec, 5);
  const xTicks = resolveTicks(scaleLinear(xDom, [0, 100]), xAxisSpec, 5);

  const leftM = pad + measureYAxisMargin(yTicks, yAxisSpec, theme);
  const rightM = pad + 12;
  const topM = pad + chrome.topTitleH + 6;
  const bottomM = pad + 22 + 22 + chrome.bottomFooterH;
  const plotW = Math.max(90, W - leftM - rightM);
  const H = spec.height ?? Math.round(topM + plotW * 0.92 + bottomM);
  const plot: PlotRect = {
    x: leftM,
    y: topM,
    w: plotW,
    h: Math.max(90, H - topM - bottomM),
  };

  const xScale = scaleLinear(xDom, [plot.x, plot.x + plot.w]);
  const yScale = scaleLinear(yDom, [plot.y + plot.h, plot.y]);
  const clipId = defs.add("clip-ts", el("clipPath", {}, el("rect", { x: plot.x, y: plot.y, width: plot.w, height: plot.h })));

  // Compute physical isopycnal levels across the plot corners
  const cornerSigmas = [
    seawaterSigmaT(xDom[0], yDom[1]),
    seawaterSigmaT(xDom[1], yDom[0]),
  ];
  const sLo = Math.floor(Math.min(...cornerSigmas));
  const sHi = Math.ceil(Math.max(...cornerSigmas));
  const isoLevels = spec.isopycnals ?? Array.from({ length: Math.max(1, sHi - sLo + 1) }, (_, i) => sLo + i);

  const isoNodes: SvgElement[] = [];
  const steps = 28;
  for (const sig of isoLevels) {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = yDom[0] + ((yDom[1] - yDom[0]) * i) / steps;
      const sal = salinityForSigmaT(sig, t, xDom[0], xDom[1]);
      if (sal !== null) {
        pts.push({ x: xScale(sal), y: yScale(t) });
      }
    }
    if (pts.length > 1) {
      const d = pts.map((p, idx) => `${idx === 0 ? "M" : "L"} ${n(p.x)} ${n(p.y)}`).join(" ");
      isoNodes.push(
        el("path", {
          d,
          fill: "none",
          stroke: theme.ink,
          "stroke-width": 0.72,
          "stroke-dasharray": "3 2.2",
        }),
      );
    }
  }

  const body: SvgChild[] = [];
  body.push(
    ...renderAnnotationsUnder(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xToPx: (x) => xScale(Number(x)),
      yToPx: (y) => yScale(y),
      theme,
      defs,
    }),
  );

  body.push(el("g", { class: "kc-ts-isopycnals", "clip-path": `url(#${clipId})` }, isoNodes));

  // Optional isopycnal leader callout (e.g. "등밀도선")
  if (spec.isopycnalLabel) {
    const il = spec.isopycnalLabel;
    const px = xScale(il.x);
    const py = yScale(il.y);
    const lx = px + (il.dx ?? 18);
    const ly = py + (il.dy ?? 12);
    body.push(
      el("line", { x1: px, y1: py, x2: lx - 3, y2: ly, stroke: theme.ink, "stroke-width": theme.stroke.leader }),
      richText(il.text, {
        x: lx,
        y: ly,
        anchor: "start",
        size: theme.fontSize.dataLabel - 1,
        voice: "gothic",
        theme,
        halo: true,
      }),
    );
  }

  // Water mass tracks & points
  const pointNodes: SvgElement[] = [];
  const labelNodes: SvgElement[] = [];
  spec.series.forEach((s, si) => {
    const mapped = s.points.map((p) => ({ pt: p, px: xScale(p.x), py: yScale(p.y) }));
    if (s.connect && mapped.length > 1) {
      const d = mapped.map((m, idx) => `${idx === 0 ? "M" : "L"} ${n(m.px)} ${n(m.py)}`).join(" ");
      pointNodes.push(
        el("path", {
          d,
          fill: "none",
          stroke: theme.ink,
          "stroke-width": 1.1,
          "stroke-dasharray": lineDashArray(s.lineStyle),
        }),
      );
    }
    const shape = s.marker ?? DEFAULT_MARKER_SHAPES[si % DEFAULT_MARKER_SHAPES.length];
    const r = s.markerRadius ?? 2.6;
    for (const { pt, px, py } of mapped) {
      const mk = renderMarker(pt.marker ?? shape, px, py, r, theme, {
        fill: pt.fill ? resolveFill(pt.fill, defs, theme, si) : s.fill ? resolveFill(s.fill, defs, theme, si) : undefined,
        strokeWidth: 0.85,
      });
      if (mk) pointNodes.push(mk);
      if (pt.label) {
        const [dx, dy] = pt.labelOffset ?? [12, 0];
        const lx = px + dx;
        const ly = py + dy;
        if (pt.leader) {
          const dist = Math.hypot(dx, dy) || 1;
          labelNodes.push(
            el("line", {
              x1: px + (dx / dist) * (r + 1.5),
              y1: py + (dy / dist) * (r + 1.5),
              x2: lx - (dx / dist) * 6,
              y2: ly - (dy / dist) * 6,
              stroke: theme.ink,
              "stroke-width": theme.stroke.leader,
            }),
          );
        }
        labelNodes.push(
          richText(pt.label, {
            x: lx,
            y: ly,
            anchor: dx > 4 ? "start" : dx < -4 ? "end" : "middle",
            size: theme.fontSize.dataLabel - 0.5,
            voice: pt.voice,
            theme,
            halo: true,
          }),
        );
      }
    }
  });
  body.push(el("g", { class: "kc-ts-points" }, pointNodes));
  if (labelNodes.length > 0) body.push(el("g", { class: "kc-ts-labels" }, labelNodes));

  // Four-sided inward ticks (matching classic oceanography T-S diagram frame)
  const yRendered = renderNumericYAxis({ scale: yScale, ticks: yTicks, axis: yAxisSpec, side: "left", plot, frame, theme, defs });
  const xRendered = renderNumericXAxis({ scale: xScale, ticks: xTicks, axis: xAxisSpec, plot, frame, theme, defs });
  const mirrorTicks: SvgElement[] = [];
  for (const t of yTicks) {
    const py = yScale(t.value);
    if (py > plot.y + 1 && py < plot.y + plot.h - 1) {
      mirrorTicks.push(el("line", { x1: crisp(plot.x + plot.w), y1: crisp(py), x2: crisp(plot.x + plot.w) - 3.5, y2: crisp(py), stroke: theme.ink, "stroke-width": theme.stroke.tick }));
    }
  }
  for (const t of xTicks) {
    const px = xScale(t.value);
    if (px > plot.x + 1 && px < plot.x + plot.w - 1) {
      mirrorTicks.push(el("line", { x1: crisp(px), y1: crisp(plot.y), x2: crisp(px), y2: crisp(plot.y) + 3.5, stroke: theme.ink, "stroke-width": theme.stroke.tick }));
    }
  }

  const border = renderPlotBorder(plot, frame, theme);
  if (border) body.push(border);
  body.push(el("g", { class: "kc-axes" }, [...yRendered.axis, ...xRendered.axis, ...mirrorTicks]));
  body.push(
    ...renderAnnotationsOver(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xToPx: (x) => xScale(Number(x)),
      yToPx: (y) => yScale(y),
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
