/**
 * kice-energy-level: Quantum Energy Levels & Electron Transitions
 * Covers KICE reference: 에너지 준위·전이 (13 refs, e.g. 2027-CSAT-physics1-Q04-F01)
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { registerArrowMarker } from "../core/patterns";
import { extent, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { measureText, renderMathFraction, richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceEnergyLevelSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKiceEnergyLevel(spec: KiceEnergyLevelSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const W = spec.width ?? 285;
  const chrome = measureChrome(spec, theme);

  const [eMin, eMax] = extent(spec.levels.map((l) => l.energy));
  const span = Math.max(1e-6, eMax - eMin);

  // Measure left/right label columns
  const hasFractions = spec.levels.some((l) => typeof l.leftLabel === "object" && l.leftLabel !== null);
  const leftColW = hasFractions ? 88 : Math.max(36, ...spec.levels.map((l) => (typeof l.leftLabel === "string" ? measureText(l.leftLabel, theme.fontSize.tick) + 12 : 0)));
  const rightColW = Math.max(32, ...spec.levels.map((l) => (l.rightLabel ? measureText(l.rightLabel, theme.fontSize.tick) + 10 : 0)));

  const axisX = pad + leftColW + 14;
  const barX0 = axisX;
  const barX1 = W - pad - rightColW;
  const topM = pad + chrome.topTitleH + 34;
  const bottomM = pad + 20 + chrome.bottomFooterH;
  const H = spec.height ?? Math.round(topM + 240 + bottomM);
  const plotY0 = topM;
  const plotY1 = H - bottomM;

  // Map energy to Y coordinate (proportional or gently compressed so upper n=3,4 remain legible)
  const mapVal = (e: number): number => {
    const t = (e - eMin) / span;
    return spec.spacing === "compressed" ? Math.pow(t, 0.72) : t;
  };
  const yScale = scaleLinear([0, 1], [plotY1, plotY0]);
  const levelY = new Map<string, number>();
  for (const lv of spec.levels) {
    levelY.set(lv.id, yScale(mapVal(lv.energy)));
  }

  const arrowId = registerArrowMarker(defs, theme);
  const body: SvgChild[] = [];

  // Upward Energy Axis
  body.push(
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
  );

  // Horizontal level bars & right-side labels (n=1, n=2, ...)
  const sortedTopDown = [...spec.levels].sort((a, b) => (levelY.get(a.id) ?? 0) - (levelY.get(b.id) ?? 0));
  const levelNodes: SvgElement[] = [];
  for (const lv of sortedTopDown) {
    const y = levelY.get(lv.id)!;
    levelNodes.push(
      el("line", {
        x1: barX0,
        y1: crisp(y),
        x2: barX1,
        y2: crisp(y),
        stroke: theme.ink,
        "stroke-width": 1.9,
      }),
    );
    if (lv.rightLabel) {
      levelNodes.push(
        richText(lv.rightLabel, {
          x: barX1 + 6,
          y,
          anchor: "start",
          size: theme.fontSize.tick,
          theme,
        }),
      );
    }
  }
  body.push(el("g", { class: "kc-energy-levels" }, levelNodes));

  // Collision-free vertical layout for left-side fraction/energy labels with angled leader lines
  const leftLabeled = sortedTopDown.filter((l) => l.leftLabel !== undefined);
  const minGap = hasFractions ? theme.fontSize.tick * 2.55 : theme.fontSize.tick * 1.45;
  const placedYs = leftLabeled.map((l) => levelY.get(l.id)!);
  // Push overlapping top labels gently downward (like real 2027-CSAT-physics1-Q04-F01)
  for (let i = 1; i < placedYs.length; i++) {
    if (placedYs[i] - placedYs[i - 1] < minGap) {
      placedYs[i] = placedYs[i - 1] + minGap;
    }
  }
  // Keep bottom-most label pinned to its true level if there is room above it
  const lastIdx = placedYs.length - 1;
  if (lastIdx >= 0) {
    const trueLast = levelY.get(leftLabeled[lastIdx].id)!;
    if (placedYs[lastIdx] <= trueLast) {
      placedYs[lastIdx] = trueLast;
    }
  }

  const leftLabelNodes: SvgElement[] = [];
  const labelRightX = axisX - 24;
  leftLabeled.forEach((lv, i) => {
    const trueY = levelY.get(lv.id)!;
    const drawY = placedYs[i];
    // Draw horizontal or angled connector line to axis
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
    const lbl = lv.leftLabel!;
    if (typeof lbl === "string") {
      leftLabelNodes.push(
        richText(lbl, {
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
          ...lbl,
          x: labelRightX,
          y: drawY,
          anchor: "end",
          size: theme.fontSize.tick,
          theme,
        }),
      );
    }
  });
  body.push(el("g", { class: "kc-energy-left-labels" }, leftLabelNodes));

  // Transition arrows
  const transNodes: SvgElement[] = [];
  const nTrans = Math.max(1, spec.transitions.length);
  spec.transitions.forEach((tr, i) => {
    const yFrom = levelY.get(tr.from);
    const yTo = levelY.get(tr.to);
    if (yFrom === undefined || yTo === undefined) return;
    const frac = tr.xPos ?? (i + 1) / (nTrans + 1);
    const tx = crisp(barX0 + 14 + (barX1 - barX0 - 28) * frac);
    const dir = yTo > yFrom ? 1 : -1;
    transNodes.push(
      el("line", {
        x1: tx,
        y1: yFrom + dir * 1.5,
        x2: tx,
        y2: yTo - dir * 2.5,
        stroke: theme.ink,
        "stroke-width": 1.0,
        "marker-end": `url(#${arrowId})`,
      }),
    );
    if (tr.label) {
      const side = tr.labelSide ?? "right";
      transNodes.push(
        richText(tr.label, {
          x: tx + (side === "right" ? 5 : -5),
          y: (yFrom + yTo) / 2,
          anchor: side === "right" ? "start" : "end",
          size: theme.fontSize.dataLabel,
          theme,
        }),
      );
    }
  });
  body.push(el("g", { class: "kc-energy-transitions" }, transNodes));

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
