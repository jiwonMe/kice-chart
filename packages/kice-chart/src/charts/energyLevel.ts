/**
 * kice-energy-level: Quantum Energy Levels & Electron Transitions
 * Covers KICE reference: 에너지 준위·전이 (13 refs, e.g. 2027-CSAT-physics1-Q04-F01)
 */

import { buildKiceChromeNodes, buildKiceDocument, measureChrome } from "../core/frame";
import { registerArrowMarker, renderWavyArrow } from "../core/patterns";
import { extent, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, measureText, renderMathFraction, richText, stripMarkup } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceEnergyLevelSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export interface KiceEnergyLevelRowLayout {
  id: string;
  energy: number;
  y: number;
  barX0: number;
  barX1: number;
  rightLabel: string;
  rightRichLabel: string;
  leftRichLabel: string;
  rightLabelNode: SvgElement | null;
  leftLabelNodes: SvgElement[];
}

export interface KiceEnergyTransitionLayout {
  ti: number;
  key: string;
  from: string;
  to: string;
  fromLabel: string;
  toLabel: string;
  deltaEnergy: number;
  direction: "emission" | "absorption";
  x: number;
  y1: number;
  y2: number;
  length: number;
  label: string;
  richLabel: string;
  labelNode: SvgElement | null;
  wavyNode: SvgElement | null;
}

export interface KiceEnergyLevelLayout {
  spec: KiceEnergyLevelSpec;
  theme: KiceTheme;
  width: number;
  height: number;
  axisX: number;
  barX0: number;
  barX1: number;
  arrowId: string;
  energyUnit: string;
  axisNodes: SvgElement[];
  levels: KiceEnergyLevelRowLayout[];
  transitions: KiceEnergyTransitionLayout[];
  defsNodes: SvgElement[];
  headerNodes: SvgChild[];
  footerNodes: SvgChild[];
}

function formatLeftLabelText(lbl: KiceEnergyLevelSpec["levels"][number]["leftLabel"], fallbackEnergy: number): string {
  if (lbl === undefined) return formatKiceNumber(fallbackEnergy);
  if (typeof lbl === "string") return lbl;
  return `${lbl.sign ?? ""}${lbl.num}/${lbl.den}${lbl.suffix ? ` ${lbl.suffix}` : ""}`;
}

export function computeKiceEnergyLevelLayout(spec: KiceEnergyLevelSpec, defs = new DefsRegistry(), embedded = false): KiceEnergyLevelLayout {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const W = spec.width ?? 285;
  const chrome = measureChrome(spec, theme);

  const [eMin, eMax] = extent(spec.levels.map((l) => l.energy));
  const span = Math.max(1e-6, eMax - eMin);

  const hasFractions = spec.levels.some((l) => typeof l.leftLabel === "object" && l.leftLabel !== null);
  const leftColW = hasFractions
    ? Math.max(88, theme.fontSize.tick * 4.4)
    : Math.max(36, ...spec.levels.map((l) => (typeof l.leftLabel === "string" ? measureText(l.leftLabel, theme.fontSize.tick) + 12 : 0)));
  const rightColW = Math.max(32, ...spec.levels.map((l) => (l.rightLabel ? measureText(l.rightLabel, theme.fontSize.tick) + 10 : 0)));

  const axisX = pad + leftColW + 14;
  const barX0 = axisX;
  const barX1 = W - pad - rightColW;
  const topM = pad + chrome.topTitleH + Math.max(34, hasFractions ? theme.fontSize.axisLabel * 2.2 : theme.fontSize.axisLabel * 1.6);
  const bottomM = pad + 20 + chrome.bottomFooterH;
  const H = spec.height ?? Math.round(topM + 240 + bottomM);
  const plotY0 = topM;
  const plotY1 = H - bottomM;

  const mapVal = (e: number): number => {
    const t = (e - eMin) / span;
    return spec.spacing === "compressed" ? Math.pow(t, 0.72) : t;
  };
  const yScale = scaleLinear([0, 1], [plotY1, plotY0]);
  const levelY = new Map<string, number>();
  const levelById = new Map<string, KiceEnergyLevelSpec["levels"][number]>();
  for (const lv of spec.levels) {
    levelY.set(lv.id, yScale(mapVal(lv.energy)));
    levelById.set(lv.id, lv);
  }

  const arrowId = registerArrowMarker(defs, theme);
  const axisNodes: SvgElement[] = [
    el("line", {
      x1: crisp(axisX),
      y1: plotY1 + 14,
      x2: crisp(axisX),
      y2: plotY0 - 22,
      stroke: theme.ink,
      "stroke-width": theme.stroke.axis,
      "marker-end": `url(#${arrowId})`,
    }),
    richText(spec.axisLabel ?? "에너지", {
      x: axisX - 8,
      y: plotY0 - 17,
      anchor: "end",
      size: theme.fontSize.axisLabel,
      voice: "gothic",
      theme,
    }),
  ];

  const sortedTopDown = [...spec.levels].sort((a, b) => (levelY.get(a.id) ?? 0) - (levelY.get(b.id) ?? 0));

  // Collision-free vertical layout for left-side fraction/energy labels
  const leftLabeled = sortedTopDown.filter((l) => l.leftLabel !== undefined);
  const minGap = hasFractions ? theme.fontSize.tick * 2.55 : theme.fontSize.tick * 1.45;
  const placedYs = leftLabeled.map((l) => levelY.get(l.id)!);
  for (let i = 1; i < placedYs.length; i++) {
    if (placedYs[i] - placedYs[i - 1] < minGap) {
      placedYs[i] = placedYs[i - 1] + minGap;
    }
  }
  const lastIdx = placedYs.length - 1;
  if (lastIdx >= 0) {
    const trueLast = levelY.get(leftLabeled[lastIdx].id)!;
    if (placedYs[lastIdx] <= trueLast) placedYs[lastIdx] = trueLast;
  }

  const placedYById = new Map<string, number>();
  leftLabeled.forEach((lv, i) => placedYById.set(lv.id, placedYs[i]));

  const labelRightX = axisX - 24;
  const levels: KiceEnergyLevelRowLayout[] = sortedTopDown.map((lv) => {
    const trueY = levelY.get(lv.id)!;
    const rightLabelNode = lv.rightLabel
      ? richText(lv.rightLabel, { x: barX1 + 6, y: trueY, anchor: "start", size: theme.fontSize.tick, theme })
      : null;

    const leftLabelNodes: SvgElement[] = [];
    if (lv.leftLabel !== undefined) {
      const drawY = placedYById.get(lv.id) ?? trueY;
      if (Math.abs(drawY - trueY) > 1.5 || typeof lv.leftLabel === "object") {
        leftLabelNodes.push(
          el("line", {
            x1: labelRightX + 3,
            y1: drawY,
            x2: axisX,
            y2: trueY,
            stroke: theme.ink,
            "stroke-width": theme.stroke.leader,
          }),
        );
      }
      if (typeof lv.leftLabel === "string") {
        leftLabelNodes.push(
          richText(lv.leftLabel, {
            x: Math.abs(drawY - trueY) > 1.5 ? labelRightX : axisX - 6,
            y: drawY,
            anchor: "end",
            size: theme.fontSize.tick,
            theme,
          }),
        );
      } else {
        leftLabelNodes.push(
          renderMathFraction({
            ...lv.leftLabel,
            x: labelRightX,
            y: drawY,
            anchor: "end",
            size: theme.fontSize.tick,
            theme,
          }),
        );
      }
    }

    const rightRich = lv.rightLabel ?? `n=${lv.id}`;
    return {
      id: lv.id,
      energy: lv.energy,
      y: trueY,
      barX0,
      barX1,
      rightLabel: stripMarkup(rightRich),
      rightRichLabel: rightRich,
      leftRichLabel: formatLeftLabelText(lv.leftLabel, lv.energy),
      rightLabelNode,
      leftLabelNodes,
    };
  });

  const nTrans = Math.max(1, spec.transitions.length);
  const transitions: KiceEnergyTransitionLayout[] = [];
  spec.transitions.forEach((tr, i) => {
    const yFrom = levelY.get(tr.from);
    const yTo = levelY.get(tr.to);
    const fromLv = levelById.get(tr.from);
    const toLv = levelById.get(tr.to);
    if (yFrom === undefined || yTo === undefined || !fromLv || !toLv) return;
    const frac = tr.xPos ?? (i + 1) / (nTrans + 1);
    const tx = crisp(barX0 + 14 + (barX1 - barX0 - 28) * frac);
    const dir = yTo > yFrom ? 1 : -1;
    const y1 = yFrom + dir * 1.5;
    const y2 = yTo - dir * 2.5;
    const midY = (yFrom + yTo) / 2;
    const side = tr.labelSide ?? "right";

    let wavyNode: SvgElement | null = null;
    if (tr.wavy) {
      wavyNode = renderWavyArrow(tx + 3, midY, tx + 24, defs, theme, 2.5, 2.6);
    }

    const labelNode = tr.label
      ? richText(tr.label, {
          x: tx + (tr.wavy ? 28 : side === "right" ? 5 : -5),
          y: midY,
          anchor: tr.wavy || side === "right" ? "start" : "end",
          size: theme.fontSize.dataLabel,
          theme,
        })
      : null;

    const richLabel = tr.label ?? `${fromLv.rightLabel ?? tr.from} → ${toLv.rightLabel ?? tr.to}`;
    transitions.push({
      ti: i,
      key: `tr-${i}-${tr.from}-${tr.to}`,
      from: tr.from,
      to: tr.to,
      fromLabel: fromLv.rightLabel ?? `*n*=${tr.from}`,
      toLabel: toLv.rightLabel ?? `*n*=${tr.to}`,
      deltaEnergy: Math.abs(fromLv.energy - toLv.energy),
      direction: toLv.energy < fromLv.energy ? "emission" : "absorption",
      x: tx,
      y1,
      y2,
      length: Math.abs(y2 - y1),
      label: stripMarkup(richLabel),
      richLabel,
      labelNode,
      wavyNode,
    });
  });

  const { header: headerNodes, footer: footerNodes } = buildKiceChromeNodes({ width: W, height: H, spec, theme, embedded });
  const defsNodes = (defs.toElement()?.children ?? []) as SvgElement[];

  return {
    spec,
    theme,
    width: W,
    height: H,
    axisX,
    barX0,
    barX1,
    arrowId,
    energyUnit: spec.energyUnit ?? "",
    axisNodes,
    levels,
    transitions,
    defsNodes,
    headerNodes,
    footerNodes,
  };
}

export function renderKiceEnergyLevel(spec: KiceEnergyLevelSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const layout = computeKiceEnergyLevelLayout(spec, defs, embedded);
  const body: SvgChild[] = [...layout.axisNodes];

  const levelNodes: SvgElement[] = [];
  const leftLabelNodes: SvgElement[] = [];
  for (const lv of layout.levels) {
    levelNodes.push(
      el("line", {
        x1: lv.barX0,
        y1: crisp(lv.y),
        x2: lv.barX1,
        y2: crisp(lv.y),
        stroke: layout.theme.ink,
        "stroke-width": Math.max(1.9, layout.theme.stroke.dataLine * 0.8),
      }),
    );
    if (lv.rightLabelNode) levelNodes.push(lv.rightLabelNode);
    leftLabelNodes.push(...lv.leftLabelNodes);
  }
  body.push(el("g", { class: "kc-energy-levels" }, levelNodes));
  body.push(el("g", { class: "kc-energy-left-labels" }, leftLabelNodes));

  const transNodes: SvgElement[] = [];
  for (const tr of layout.transitions) {
    transNodes.push(
      el("line", {
        x1: tr.x,
        y1: tr.y1,
        x2: tr.x,
        y2: tr.y2,
        stroke: layout.theme.ink,
        "stroke-width": Math.max(1.0, layout.theme.stroke.axis * 0.9),
        "marker-end": `url(#${layout.arrowId})`,
      }),
    );
    if (tr.wavyNode) transNodes.push(tr.wavyNode);
    if (tr.labelNode) transNodes.push(tr.labelNode);
  }
  body.push(el("g", { class: "kc-energy-transitions" }, transNodes));

  return {
    node: buildKiceDocument({ width: layout.width, height: layout.height, spec, theme: layout.theme, defs, body, embedded }),
    width: layout.width,
    height: layout.height,
  };
}
