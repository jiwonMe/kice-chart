/**
 * kice-reaction-path: Reaction Coordinate / Enthalpy & Activation Energy Barrier
 * Covers KICE reference: 반응 경로·에너지 장벽 (4 refs, e.g. 2023-CSAT-chem2-Q03-F01)
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { lineDashArray, registerArrowMarker, registerStartArrowMarker } from "../core/patterns";
import { extent, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { richText, verticalStackText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceReactionPathSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKiceReactionPath(spec: KiceReactionPathSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);
  const W = spec.width ?? 270;
  const H = spec.height ?? Math.round(210 + chrome.topTitleH + chrome.bottomFooterH);

  const leftM = pad + 32;
  const rightM = pad + 18;
  const topM = pad + chrome.topTitleH + 16;
  const bottomM = pad + 26 + chrome.bottomFooterH;
  const plotX = leftM;
  const plotY = topM;
  const plotW = Math.max(90, W - leftM - rightM);
  const plotH = Math.max(80, H - topM - bottomM);

  const energies = spec.curves.flatMap((c) => [c.reactantEnergy, c.peakEnergy, c.productEnergy]);
  const [eMin, eMax] = extent(energies);
  const span = Math.max(1, eMax - eMin);
  const yScale = scaleLinear([eMin - span * 0.2, eMax + span * 0.16], [plotY + plotH, plotY]);

  const arrowEnd = registerArrowMarker(defs, theme);
  const arrowStart = registerStartArrowMarker(defs, theme);
  const body: SvgChild[] = [];

  // Reaction barrier curves (flat reactant shelf -> smooth bell peak -> flat product shelf)
  const curveNodes: SvgElement[] = [];
  const xShelf1End = plotX + plotW * 0.24;
  const xPeak = plotX + plotW * 0.49;
  const xShelf2Start = plotX + plotW * 0.72;
  const xEnd = plotX + plotW * 0.96;

  for (const c of spec.curves) {
    const yR = yScale(c.reactantEnergy);
    const yP = yScale(c.peakEnergy);
    const yPr = yScale(c.productEnergy);

    const d = [
      `M ${n(plotX)} ${n(yR)}`,
      `L ${n(xShelf1End)} ${n(yR)}`,
      `C ${n(xShelf1End + plotW * 0.12)} ${n(yR)} ${n(xPeak - plotW * 0.13)} ${n(yP)} ${n(xPeak)} ${n(yP)}`,
      `C ${n(xPeak + plotW * 0.12)} ${n(yP)} ${n(xShelf2Start - plotW * 0.11)} ${n(yPr)} ${n(xShelf2Start)} ${n(yPr)}`,
      `L ${n(xEnd)} ${n(yPr)}`,
    ].join(" ");

    curveNodes.push(
      el("path", {
        d,
        fill: "none",
        stroke: theme.ink,
        "stroke-width": theme.stroke.dataLine + 0.3,
        "stroke-dasharray": lineDashArray(c.lineStyle),
        "stroke-linecap": "round",
      }),
    );

    if (c.label) {
      curveNodes.push(
        richText(c.label, {
          x: xPeak,
          y: yP - 12,
          anchor: "middle",
          size: theme.fontSize.dataLabel - 1,
          theme,
        }),
      );
    }
  }
  body.push(el("g", { class: "kc-reaction-curves" }, curveNodes));

  // Reactant & Product labels placed above shelves
  const first = spec.curves[0];
  if (first) {
    body.push(
      richText(spec.reactantLabel, {
        x: plotX + plotW * 0.16,
        y: yScale(first.reactantEnergy) - 14,
        anchor: "middle",
        size: theme.fontSize.dataLabel + 1,
        theme,
      }),
      richText(spec.productLabel, {
        x: plotX + plotW * 0.84,
        y: yScale(first.productEnergy) - 14,
        anchor: "middle",
        size: theme.fontSize.dataLabel + 1,
        theme,
      }),
    );
  }

  // Optional vertical dimension arrows (E_a, ΔH)
  if (spec.dimensions?.length) {
    const dimNodes: SvgElement[] = [];
    for (const dim of spec.dimensions) {
      const y1 = yScale(dim.fromEnergy);
      const y2 = yScale(dim.toEnergy);
      const dx = crisp(plotX + plotW * (dim.xPos ?? 0.5));
      dimNodes.push(
        el("line", { x1: xShelf1End, y1: crisp(y1), x2: dx + 6, y2: crisp(y1), stroke: theme.inkMuted, "stroke-width": 0.65, "stroke-dasharray": "3 2" }),
        el("line", { x1: xPeak, y1: crisp(y2), x2: dx + 6, y2: crisp(y2), stroke: theme.inkMuted, "stroke-width": 0.65, "stroke-dasharray": "3 2" }),
        el("line", {
          x1: dx,
          y1: y1,
          x2: dx,
          y2: y2,
          stroke: theme.ink,
          "stroke-width": 0.9,
          "marker-start": `url(#${arrowStart})`,
          "marker-end": `url(#${arrowEnd})`,
        }),
        richText(dim.label, {
          x: dx + 7,
          y: (y1 + y2) / 2,
          anchor: "start",
          size: theme.fontSize.dataLabel - 1,
          theme,
        }),
      );
    }
    body.push(el("g", { class: "kc-reaction-dimensions" }, dimNodes));
  }

  // Open arrow axes
  body.push(
    el("line", { x1: crisp(plotX), y1: crisp(plotY + plotH), x2: crisp(plotX), y2: plotY - 8, stroke: theme.ink, "stroke-width": theme.stroke.axis, "marker-end": `url(#${arrowEnd})` }),
    el("line", { x1: crisp(plotX), y1: crisp(plotY + plotH), x2: plotX + plotW + 8, y2: crisp(plotY + plotH), stroke: theme.ink, "stroke-width": theme.stroke.axis, "marker-end": `url(#${arrowEnd})` }),
    verticalStackText(spec.yLabel ?? "엔탈피", { x: plotX - 18, cy: plotY + plotH * 0.25, voice: "gothic", theme }),
    richText(spec.xLabel ?? "반응의 진행", { x: plotX + plotW + 6, y: plotY + plotH + 17, anchor: "end", size: theme.fontSize.axisLabel, voice: "gothic", theme }),
  );

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
