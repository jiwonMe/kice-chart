/**
 * kice-ts-diagram: Seawater Temperature–Salinity (T–S) Diagram with Physical Isopycnals
 * Covers KICE reference: 수온·염분도 (9 refs, e.g. 2023-SEP-earth1-Q03-F01)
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
import { DEFAULT_MARKER_SHAPES, lineDashArray, renderMarker, resolveFill, type KiceLineStyle, type KiceMarkerShape } from "../core/patterns";
import { extent, niceDomain, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, richText, stripMarkup } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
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

export interface KiceTSPointLayout {
  key: string;
  si: number;
  pi: number;
  salinity: number;
  temp: number;
  sigmaT: number;
  px: number;
  py: number;
  radius: number;
  shape: KiceMarkerShape;
  label: string;
  richLabel: string;
  seriesLabel: string;
  markerNode: SvgElement | null;
  labelNodes: SvgElement[];
}

export interface KiceTSSeriesLayout {
  key: string;
  si: number;
  label: string;
  connect: boolean;
  pathD: string | null;
  pathLength: number;
  lineStyle: KiceLineStyle;
  dashArray: string | undefined;
  points: KiceTSPointLayout[];
}

export interface KiceTSDiagramLayout {
  spec: KiceTSDiagramSpec;
  theme: KiceTheme;
  width: number;
  height: number;
  plot: PlotRect;
  clipId: string;
  isopycnalPaths: { sigma: number; d: string }[];
  isopycnalLabelNodes: SvgElement[];
  series: KiceTSSeriesLayout[];
  allPoints: KiceTSPointLayout[];
  defsNodes: SvgElement[];
  headerNodes: SvgChild[];
  underlayNodes: SvgChild[];
  overlayNodes: SvgChild[];
  footerNodes: SvgChild[];
}

export function computeKiceTSDiagramLayout(spec: KiceTSDiagramSpec, defs = new DefsRegistry(), embedded = false): KiceTSDiagramLayout {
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
  const bottomM = pad + Math.max(22, theme.fontSize.tick * 1.25) + Math.max(22, theme.fontSize.axisLabel * 1.15) + chrome.bottomFooterH;
  const plotW = Math.max(90, W - leftM - rightM);
  const H = spec.height ?? Math.round(topM + plotW * 0.92 + bottomM);
  const plot: PlotRect = { x: leftM, y: topM, w: plotW, h: Math.max(90, H - topM - bottomM) };

  const xScale = scaleLinear(xDom, [plot.x, plot.x + plot.w]);
  const yScale = scaleLinear(yDom, [plot.y + plot.h, plot.y]);
  const clipId = defs.add("clip-ts", el("clipPath", {}, el("rect", { x: plot.x, y: plot.y, width: plot.w, height: plot.h })));

  const cornerSigmas = [seawaterSigmaT(xDom[0], yDom[1]), seawaterSigmaT(xDom[1], yDom[0])];
  const sLo = Math.floor(Math.min(...cornerSigmas));
  const sHi = Math.ceil(Math.max(...cornerSigmas));
  const isoLevels = spec.isopycnals ?? Array.from({ length: Math.max(1, sHi - sLo + 1) }, (_, i) => sLo + i);

  const isopycnalPaths: { sigma: number; d: string }[] = [];
  const steps = 28;
  for (const sig of isoLevels) {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = yDom[0] + ((yDom[1] - yDom[0]) * i) / steps;
      const sal = salinityForSigmaT(sig, t, xDom[0], xDom[1]);
      if (sal !== null) pts.push({ x: xScale(sal), y: yScale(t) });
    }
    if (pts.length > 1) {
      isopycnalPaths.push({ sigma: sig, d: pts.map((p, idx) => `${idx === 0 ? "M" : "L"} ${n(p.x)} ${n(p.y)}`).join(" ") });
    }
  }

  const underlayNodes: SvgChild[] = [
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
  ];

  const isopycnalLabelNodes: SvgElement[] = [];
  if (spec.isopycnalLabel) {
    const il = spec.isopycnalLabel;
    const px = xScale(il.x);
    const py = yScale(il.y);
    const lx = px + (il.dx ?? 18);
    const ly = py + (il.dy ?? 12);
    isopycnalLabelNodes.push(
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

  const seriesLayouts: KiceTSSeriesLayout[] = [];
  const allPoints: KiceTSPointLayout[] = [];

  spec.series.forEach((s, si) => {
    const mapped = s.points.map((pt, pi) => ({ pt, pi, px: xScale(pt.x), py: yScale(pt.y) }));
    let pathD: string | null = null;
    let pathLength = 0;
    if (s.connect && mapped.length > 1) {
      pathD = mapped.map((m, idx) => `${idx === 0 ? "M" : "L"} ${n(m.px)} ${n(m.py)}`).join(" ");
      for (let i = 0; i < mapped.length - 1; i++) {
        pathLength += Math.hypot(mapped[i + 1].px - mapped[i].px, mapped[i + 1].py - mapped[i].py);
      }
    }
    const shape = s.marker ?? DEFAULT_MARKER_SHAPES[si % DEFAULT_MARKER_SHAPES.length];
    const r = s.markerRadius ?? 3.0;
    const lineStyle: KiceLineStyle = s.lineStyle ?? "solid";
    const seriesLabel = s.label ? stripMarkup(s.label) : `해역 ${si + 1}`;

    const pts: KiceTSPointLayout[] = mapped.map(({ pt, pi, px, py }) => {
      const ptShape = pt.marker ?? shape;
      const markerNode = renderMarker(ptShape, px, py, r, theme, {
        fill: pt.fill ? resolveFill(pt.fill, defs, theme, si) : s.fill ? resolveFill(s.fill, defs, theme, si) : undefined,
        strokeWidth: 0.95,
      });
      const labelNodes: SvgElement[] = [];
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

      const richLabel = pt.label ?? `${seriesLabel} #${pi + 1}`;
      const item: KiceTSPointLayout = {
        key: `ts-${si}-${pi}`,
        si,
        pi,
        salinity: pt.x,
        temp: pt.y,
        sigmaT: seawaterSigmaT(pt.x, pt.y),
        px,
        py,
        radius: r,
        shape: ptShape,
        label: stripMarkup(richLabel),
        richLabel,
        seriesLabel,
        markerNode,
        labelNodes,
      };
      allPoints.push(item);
      return item;
    });

    seriesLayouts.push({
      key: `tss-${si}`,
      si,
      label: seriesLabel,
      connect: Boolean(s.connect),
      pathD,
      pathLength,
      lineStyle,
      dashArray: lineDashArray(lineStyle),
      points: pts,
    });
  });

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

  const overlayNodes: SvgChild[] = [];
  const border = renderPlotBorder(plot, frame, theme);
  if (border) overlayNodes.push(border);
  overlayNodes.push(el("g", { class: "kc-axes" }, [...yRendered.axis, ...xRendered.axis, ...mirrorTicks]));
  overlayNodes.push(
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

  const { header: headerNodes, footer: footerNodes } = buildKiceChromeNodes({ width: W, height: H, spec, theme, embedded });
  const defsNodes = (defs.toElement()?.children ?? []) as SvgElement[];

  // Suppress unused import warning when formatKiceNumber is used only by consumers
  void formatKiceNumber;

  return {
    spec,
    theme,
    width: W,
    height: H,
    plot,
    clipId,
    isopycnalPaths,
    isopycnalLabelNodes,
    series: seriesLayouts,
    allPoints,
    defsNodes,
    headerNodes,
    underlayNodes,
    overlayNodes,
    footerNodes,
  };
}

export function renderKiceTSDiagram(spec: KiceTSDiagramSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const layout = computeKiceTSDiagramLayout(spec, defs, embedded);
  const body: SvgChild[] = [...layout.underlayNodes];

  body.push(
    el(
      "g",
      { class: "kc-ts-isopycnals", "clip-path": `url(#${layout.clipId})` },
      layout.isopycnalPaths.map((iso) =>
        el("path", { d: iso.d, fill: "none", stroke: layout.theme.ink, "stroke-width": 0.72, "stroke-dasharray": "3 2.2" }),
      ),
    ),
  );
  body.push(...layout.isopycnalLabelNodes);

  const pointNodes: SvgElement[] = [];
  const labelNodes: SvgElement[] = [];
  for (const s of layout.series) {
    if (s.pathD) {
      pointNodes.push(
        el("path", { d: s.pathD, fill: "none", stroke: layout.theme.ink, "stroke-width": 1.35, "stroke-dasharray": s.dashArray }),
      );
    }
    for (const pt of s.points) {
      if (pt.markerNode) pointNodes.push(pt.markerNode);
      labelNodes.push(...pt.labelNodes);
    }
  }
  body.push(el("g", { class: "kc-ts-points" }, pointNodes));
  if (labelNodes.length > 0) body.push(el("g", { class: "kc-ts-labels" }, labelNodes));
  body.push(...layout.overlayNodes);

  return {
    node: buildKiceDocument({ width: layout.width, height: layout.height, spec, theme: layout.theme, defs, body, embedded }),
    width: layout.width,
    height: layout.height,
  };
}
