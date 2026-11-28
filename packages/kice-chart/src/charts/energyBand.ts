/**
 * kice-energy-band: Semiconductor / Solid Energy Band Gap Diagram
 * Covers KICE reference: 에너지띠·띠 간격 (3 refs, e.g. 2023-JUN-physics1-Q05-F01)
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { registerArrowMarker, renderWavyArrow } from "../core/patterns";
import { extent, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceEnergyBandSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKiceEnergyBand(spec: KiceEnergyBandSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);
  const nCols = Math.max(1, spec.columns.length);
  const W = spec.width ?? Math.max(320, 120 + nCols * 150);

  const allE = [
    ...spec.columns.flatMap((c) => [...c.valence, ...c.conduction]),
    ...(spec.levels?.map((l) => l.value) ?? []),
  ];
  const dom = spec.domain ?? extent(allE);
  const span = Math.max(1, dom[1] - dom[0]);
  const yDom: [number, number] = [dom[0] - span * 0.08, dom[1] + span * 0.08];

  const leftM = pad + 56;
  const rightM = pad + 32;
  const topM = pad + chrome.topTitleH + 22;
  const bottomM = pad + 26 + chrome.bottomFooterH;
  const H = spec.height ?? Math.round(topM + 165 + bottomM);
  const plotY0 = topM;
  const plotY1 = H - bottomM;

  const yScale = scaleLinear(yDom, [plotY1, plotY0]);
  const arrowId = registerArrowMarker(defs, theme);
  const body: SvgChild[] = [];

  // Horizontal dashed reference energy levels across all columns (E_1, E_2, E_3)
  const axisX = leftM;
  const colAreaW = W - leftM - rightM - 16;
  const colGap = nCols > 1 ? Math.min(72, colAreaW * 0.24) : 0;
  const colW = (colAreaW - colGap * (nCols - 1)) / nCols;

  const levelNodes: SvgElement[] = [];
  if (spec.levels?.length) {
    for (const lv of spec.levels) {
      const ly = crisp(yScale(lv.value));
      levelNodes.push(
        el("line", { x1: axisX, y1: ly, x2: W - rightM, y2: ly, stroke: theme.inkMuted, "stroke-width": 0.68, "stroke-dasharray": "3 2" }),
        richText(lv.label, { x: axisX - 6, y: ly, anchor: "end", size: theme.fontSize.tick, theme }),
      );
    }
  }
  body.push(el("g", { class: "kc-band-levels" }, levelNodes));

  // Energy axis arrow
  body.push(
    el("line", { x1: crisp(axisX), y1: plotY1 + 8, x2: crisp(axisX), y2: plotY0 - 12, stroke: theme.ink, "stroke-width": theme.stroke.axis, "marker-end": `url(#${arrowId})` }),
    richText(spec.axisLabel ?? "에너지", { x: axisX - 6, y: plotY0 - 6, anchor: "end", size: theme.fontSize.axisLabel, voice: "gothic", theme }),
  );

  // Semiconductor columns
  const colCenters: { cx: number; x0: number; x1: number; condMidY: number; valMidY: number }[] = [];

  spec.columns.forEach((col, ci) => {
    const x0 = axisX + 18 + ci * (colW + colGap);
    const x1 = x0 + colW;
    const cx = (x0 + x1) / 2;

    const valTop = yScale(col.valence[1]);
    const valBot = yScale(col.valence[0]);
    const condTop = yScale(col.conduction[1]);
    const condBot = yScale(col.conduction[0]);
    colCenters.push({ cx, x0, x1, condMidY: (condTop + condBot) / 2, valMidY: (valTop + valBot) / 2 });

    const nodes: SvgElement[] = [
      // Conduction band (white)
      el("rect", { x: crisp(x0), y: crisp(condTop), width: colW, height: Math.max(12, condBot - condTop), fill: theme.paper, stroke: theme.ink, "stroke-width": 0.9 }),
      // Valence band (light gray)
      el("rect", { x: crisp(x0), y: crisp(valTop), width: colW, height: Math.max(12, valBot - valTop), fill: theme.fills.light, stroke: theme.ink, "stroke-width": 0.9 }),
      // Column label (A, B)
      richText(col.label, { x: cx, y: valBot + 16, anchor: "middle", size: theme.fontSize.axisLabel, theme }),
    ];

    // Electrons near bottom of conduction band
    const nE = col.electrons ?? 0;
    const eY = condBot - 5.5;
    const eXs: number[] = [];
    for (let i = 0; i < nE; i++) {
      const ex = x0 + 10 + ((colW - 20) * i) / Math.max(1, nE - 1);
      eXs.push(ex);
      nodes.push(el("circle", { cx: ex, cy: eY, r: 2.8, fill: "#D4D4D4", stroke: theme.ink, "stroke-width": 0.85 }));
    }
    if (nE > 0 && spec.electronLabel) {
      const targetEx = eXs[Math.floor(nE / 2)];
      nodes.push(
        richText(spec.electronLabel, { x: x0 + colW * 0.28, y: condTop + 11, anchor: "middle", size: theme.fontSize.dataLabel - 1.5, voice: "gothic", theme }),
        el("line", { x1: x0 + colW * 0.42, y1: condTop + 14, x2: targetEx - 2, y2: eY - 3, stroke: theme.ink, "stroke-width": 0.65 }),
      );
    }

    // Holes near top of valence band
    const nH = col.holes ?? 0;
    const hY = valTop + 5.5;
    const hXs: number[] = [];
    for (let i = 0; i < nH; i++) {
      const hx = x0 + 10 + ((colW - 20) * i) / Math.max(1, nH - 1);
      hXs.push(hx);
      nodes.push(el("circle", { cx: hx, cy: hY, r: 2.8, fill: theme.paper, stroke: theme.ink, "stroke-width": 0.85 }));
    }
    if (nH > 0 && spec.holeLabel) {
      const targetHx = hXs[Math.floor(nH / 2)];
      nodes.push(
        richText(spec.holeLabel, { x: x0 + colW * 0.35, y: valBot - 11, anchor: "middle", size: theme.fontSize.dataLabel - 1.5, voice: "gothic", theme }),
        el("line", { x1: x0 + colW * 0.44, y1: valBot - 17, x2: targetHx - 1, y2: hY + 3.2, stroke: theme.ink, "stroke-width": 0.65 }),
      );
    }

    // Recombination transition arrow + wavy photon arrow (빛)
    if (col.transition) {
      const down = col.transition.direction === "down";
      nodes.push(
        el("line", {
          x1: crisp(cx),
          y1: down ? condBot : valTop,
          x2: crisp(cx),
          y2: down ? valTop - 2 : condBot + 2,
          stroke: theme.ink,
          "stroke-width": 1.1,
          "marker-end": `url(#${arrowId})`,
        }),
      );
      if (col.transition.photonLabel) {
        const midY = (condBot + valTop) / 2;
        const waveEnd = cx + Math.min(34, colW * 0.45);
        nodes.push(
          renderWavyArrow(cx + 3, midY, waveEnd, defs, theme, 3, 2.8),
          richText(col.transition.photonLabel, { x: waveEnd + 5, y: midY, anchor: "start", size: theme.fontSize.dataLabel - 0.5, voice: "gothic", theme }),
        );
      }
    }

    body.push(el("g", { class: "kc-band-column" }, nodes));
  });

  // Shared "전도띠" / "원자가 띠" labels placed between column 0 and column 1
  if (colCenters.length >= 2) {
    const midX = (colCenters[0].x1 + colCenters[1].x0) / 2;
    if (spec.conductionLabel) {
      const ly = colCenters[0].condMidY - 2;
      body.push(
        el("line", { x1: colCenters[0].x1 + 2, y1: colCenters[0].condMidY, x2: midX - 24, y2: ly, stroke: theme.ink, "stroke-width": 0.65 }),
        el("line", { x1: colCenters[1].x0 - 2, y1: colCenters[1].condMidY, x2: midX + 24, y2: ly, stroke: theme.ink, "stroke-width": 0.65 }),
        richText(spec.conductionLabel, { x: midX, y: ly, anchor: "middle", size: theme.fontSize.dataLabel - 1, voice: "gothic", theme, halo: true }),
      );
    }
    if (spec.valenceLabel) {
      const ly = colCenters[0].valMidY + 6;
      body.push(
        el("line", { x1: colCenters[0].x1 + 2, y1: colCenters[0].valMidY, x2: midX - 28, y2: ly - 4, stroke: theme.ink, "stroke-width": 0.65 }),
        el("line", { x1: colCenters[1].x0 - 2, y1: colCenters[1].valMidY, x2: midX + 28, y2: ly - 4, stroke: theme.ink, "stroke-width": 0.65 }),
        richText(spec.valenceLabel, { x: midX, y: ly, anchor: "middle", size: theme.fontSize.dataLabel - 1, voice: "gothic", theme, halo: true }),
      );
    }
  }

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
