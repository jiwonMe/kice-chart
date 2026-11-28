/**
 * kice-contour: 2D Scalar Field Isolines / Contour Map (Zero-Dep Marching Squares)
 * Covers KICE reference: 변수 평면의 등치선 (9 refs, e.g. 2027-CSAT-earth1-Q13-F01)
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
  renderUnitBox,
  resolveTicks,
  type PlotRect,
} from "../core/frame";
import { lineDashArray, type KiceLineStyle } from "../core/patterns";
import { extent, scaleLinear } from "../core/scale";
import { DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, richText } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceContourLine, KiceContourSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

type Seg = [[number, number], [number, number]];

function extractContours(xVals: readonly number[], yVals: readonly number[], z: readonly (readonly number[])[], level: number): [number, number][][] {
  const segs: Seg[] = [];
  const rows = yVals.length;
  const cols = xVals.length;

  const interp = (a: number, b: number, va: number, vb: number): number => {
    const d = vb - va;
    if (Math.abs(d) < 1e-12) return (a + b) / 2;
    return a + ((level - va) / d) * (b - a);
  };

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const z00 = z[r][c];
      const z10 = z[r][c + 1];
      const z11 = z[r + 1][c + 1];
      const z01 = z[r + 1][c];
      const x0 = xVals[c];
      const x1 = xVals[c + 1];
      const y0 = yVals[r];
      const y1 = yVals[r + 1];

      const idx = (z00 >= level ? 1 : 0) | (z10 >= level ? 2 : 0) | (z11 >= level ? 4 : 0) | (z01 >= level ? 8 : 0);
      if (idx === 0 || idx === 15) continue;

      const top: [number, number] = [interp(x0, x1, z00, z10), y0];
      const right: [number, number] = [x1, interp(y0, y1, z10, z11)];
      const bottom: [number, number] = [interp(x0, x1, z01, z11), y1];
      const left: [number, number] = [x0, interp(y0, y1, z00, z01)];

      switch (idx) {
        case 1:
        case 14:
          segs.push([left, top]);
          break;
        case 2:
        case 13:
          segs.push([top, right]);
          break;
        case 3:
        case 12:
          segs.push([left, right]);
          break;
        case 4:
        case 11:
          segs.push([right, bottom]);
          break;
        case 5:
          segs.push([left, top], [right, bottom]);
          break;
        case 6:
        case 9:
          segs.push([top, bottom]);
          break;
        case 7:
        case 8:
          segs.push([left, bottom]);
          break;
        case 10:
          segs.push([top, right], [left, bottom]);
          break;
      }
    }
  }

  const used = new Uint8Array(segs.length);
  const paths: [number, number][][] = [];
  const same = (a: [number, number], b: [number, number]) => Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5;

  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const chain: [number, number][] = [segs[i][0], segs[i][1]];
    let extended = true;
    while (extended) {
      extended = false;
      for (let j = 0; j < segs.length; j++) {
        if (used[j]) continue;
        const [p0, p1] = segs[j];
        if (same(chain[chain.length - 1], p0)) {
          chain.push(p1);
          used[j] = 1;
          extended = true;
        } else if (same(chain[chain.length - 1], p1)) {
          chain.push(p0);
          used[j] = 1;
          extended = true;
        } else if (same(chain[0], p1)) {
          chain.unshift(p0);
          used[j] = 1;
          extended = true;
        } else if (same(chain[0], p0)) {
          chain.unshift(p1);
          used[j] = 1;
          extended = true;
        }
      }
    }
    paths.push(chain);
  }
  return paths;
}

export interface KiceContourLevelLayout {
  li: number;
  key: string;
  level: number;
  label: string;
  lineStyle: KiceLineStyle;
  dashArray: string | undefined;
  strokeWidth: number;
  branches: { d: string; length: number; midX: number; midY: number }[];
  labelNodes: SvgElement[];
}

export interface KiceContourLayout {
  spec: KiceContourSpec;
  theme: KiceTheme;
  width: number;
  height: number;
  plot: PlotRect;
  clipId: string;
  unit: string;
  levels: KiceContourLevelLayout[];
  defsNodes: SvgElement[];
  headerNodes: SvgChild[];
  underlayNodes: SvgChild[];
  overlayNodes: SvgChild[];
  footerNodes: SvgChild[];
}

export function computeKiceContourLayout(spec: KiceContourSpec, defs = new DefsRegistry(), embedded = false): KiceContourLayout {
  const theme = resolveKiceTheme(spec.theme);
  const frame = spec.frame ?? "box";
  const pad = spec.padding ?? 8;
  const W = spec.width ?? 460;
  const chrome = measureChrome(spec, theme);

  const contours: KiceContourLine[] = spec.contours ? [...spec.contours] : [];
  if (spec.grid) {
    for (const lv of spec.grid.levels) {
      const paths = extractContours(spec.grid.xValues, spec.grid.yValues, spec.grid.z, lv);
      if (paths.length > 0) {
        contours.push({
          level: lv,
          paths,
          lineStyle: lv < 0 ? "dashed" : "solid",
          strokeWidth: lv === 0 ? 1.7 : 0.95,
          label: formatKiceNumber(lv),
        });
      }
    }
  }

  const allX = spec.grid ? spec.grid.xValues : contours.flatMap((c) => c.paths.flatMap((p) => p.map((pt) => pt[0])));
  const allY = spec.grid ? spec.grid.yValues : contours.flatMap((c) => c.paths.flatMap((p) => p.map((pt) => pt[1])));

  const xDomBase: [number, number] = spec.xAxis?.domain ?? extent(allX);
  const xDom: [number, number] = spec.xAxis?.reverse ? [xDomBase[1], xDomBase[0]] : xDomBase;
  const yDomBase: [number, number] = spec.yAxis?.domain ?? extent(allY);
  const yDom: [number, number] = spec.yAxis?.reverse ? [yDomBase[1], yDomBase[0]] : yDomBase;

  const yTicks = resolveTicks(scaleLinear(yDom, [100, 0]), spec.yAxis, 5);
  const xTicks = resolveTicks(scaleLinear(xDom, [0, 100]), spec.xAxis, 6);

  const leftM = pad + measureYAxisMargin(yTicks, spec.yAxis, theme);
  const rightM = pad + (spec.rightLabels?.length ? 22 : 10);
  const topM = pad + chrome.topTitleH + 6;
  const bottomM = pad + (spec.xAxis?.hideLabels ? 8 : Math.max(22, theme.fontSize.tick * 1.25)) + (spec.xAxis?.label ? Math.max(22, theme.fontSize.axisLabel * 1.15) : 0) + chrome.bottomFooterH;
  const H = spec.height ?? Math.round(topM + 200 + bottomM);
  const plot: PlotRect = { x: leftM, y: topM, w: Math.max(90, W - leftM - rightM), h: Math.max(80, H - topM - bottomM) };

  const xScale = scaleLinear(xDom, [plot.x, plot.x + plot.w]);
  const yScale = scaleLinear(yDom, [plot.y + plot.h, plot.y]);
  const clipId = defs.add("clip-contour", el("clipPath", {}, el("rect", { x: plot.x, y: plot.y, width: plot.w, height: plot.h })));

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

  const levels: KiceContourLevelLayout[] = contours.map((c, li) => {
    const lineStyle: KiceLineStyle = c.lineStyle ?? (c.level < 0 ? "dashed" : "solid");
    const dashArray = lineDashArray(lineStyle);
    const strokeWidth = c.strokeWidth ?? (c.level === 0 ? 1.65 : 0.9);
    const branches: { d: string; length: number; midX: number; midY: number }[] = [];
    const labelNodes: SvgElement[] = [];

    for (const poly of c.paths) {
      if (poly.length < 2) continue;
      const pts = poly.map(([x, y]) => ({ x: xScale(x), y: yScale(y) }));
      const d = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${n(p.x)} ${n(p.y)}`).join(" ");
      let len = 0;
      for (let i = 0; i < pts.length - 1; i++) len += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      const mid = pts[Math.floor(pts.length / 2)];
      branches.push({ d, length: len, midX: mid.x, midY: mid.y });

      if (c.label && pts.length >= 4) {
        if (mid.x > plot.x + 14 && mid.x < plot.x + plot.w - 14 && mid.y > plot.y + 12 && mid.y < plot.y + plot.h - 12) {
          labelNodes.push(
            richText(c.label, {
              x: mid.x,
              y: mid.y,
              anchor: "middle",
              size: theme.fontSize.tick - 2,
              theme,
              halo: true,
              haloWidth: 3.8,
            }),
          );
        }
      }
    }

    return {
      li,
      key: `ct-${li}-${c.level}`,
      level: c.level,
      label: c.label ?? formatKiceNumber(c.level),
      lineStyle,
      dashArray,
      strokeWidth,
      branches,
      labelNodes,
    };
  });

  const yRendered = renderNumericYAxis({ scale: yScale, ticks: yTicks, axis: { tickDir: "out", ...spec.yAxis }, side: "left", plot, frame, theme, defs });
  const xRendered = renderNumericXAxis({ scale: xScale, ticks: xTicks, axis: { tickDir: "out", ...spec.xAxis }, plot, frame, theme, defs });

  const overlayNodes: SvgChild[] = [];
  const border = renderPlotBorder(plot, frame, theme);
  if (border) overlayNodes.push(border);
  overlayNodes.push(el("g", { class: "kc-axes" }, [...yRendered.axis, ...xRendered.axis]));

  if (spec.rightLabels?.length) {
    overlayNodes.push(
      el(
        "g",
        { class: "kc-contour-right-labels" },
        spec.rightLabels.map((rl) =>
          richText(rl.text, { x: plot.x + plot.w + 6, y: yScale(rl.y), anchor: "start", size: theme.fontSize.dataLabel, theme }),
        ),
      ),
    );
  }
  if (spec.unitBox) {
    overlayNodes.push(renderUnitBox(spec.unitBox, Math.round(plot.x + plot.w), Math.round(plot.y), theme, "end"));
  }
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
  const unitMatch = spec.unitBox ? /단위\s*:\s*(.+)$/.exec(spec.unitBox) : null;

  return {
    spec,
    theme,
    width: W,
    height: H,
    plot,
    clipId,
    unit: unitMatch ? unitMatch[1].trim() : "",
    levels,
    defsNodes,
    headerNodes,
    underlayNodes,
    overlayNodes,
    footerNodes,
  };
}

export function renderKiceContour(spec: KiceContourSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const layout = computeKiceContourLayout(spec, defs, embedded);
  const body: SvgChild[] = [...layout.underlayNodes];

  const lineNodes: SvgElement[] = [];
  const labelNodes: SvgElement[] = [];
  for (const lv of layout.levels) {
    for (const br of lv.branches) {
      lineNodes.push(
        el("path", { d: br.d, fill: "none", stroke: layout.theme.ink, "stroke-width": lv.strokeWidth, "stroke-dasharray": lv.dashArray }),
      );
    }
    labelNodes.push(...lv.labelNodes);
  }

  body.push(el("g", { class: "kc-contours", "clip-path": `url(#${layout.clipId})` }, [...lineNodes, ...labelNodes]));
  body.push(...layout.overlayNodes);

  return {
    node: buildKiceDocument({ width: layout.width, height: layout.height, spec, theme: layout.theme, defs, body, embedded }),
    width: layout.width,
    height: layout.height,
  };
}
