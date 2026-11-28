/**
 * kice-panel: Heterogeneous Multi-Panel Composition
 * Covers KICE reference: 이종 그래프 병렬 패널 (e.g. 2023-JUN-segyeji-Q19-F01 scatter + grouped bar)
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { DefsRegistry, el, type SvgChild } from "../core/svg";
import { resolveKiceTheme } from "../core/theme";
import type { KiceLeafSpec, KicePanelSpec } from "../spec/types";
import { renderKiceArea } from "./area";
import { renderKiceBar } from "./bar";
import { renderKiceCombo, type RenderChartResult } from "./combo";
import { renderKiceContour } from "./contour";
import { renderKiceElevationZone } from "./elevationZone";
import { renderKiceEnergyBand } from "./energyBand";
import { renderKiceEnergyLevel } from "./energyLevel";
import { renderKiceLine } from "./line";
import { renderKiceNumberLine } from "./numberLine";
import { renderKicePhase } from "./phase";
import { renderKicePie } from "./pie";
import { renderKicePolar } from "./polar";
import { renderKicePolarityStrip } from "./polarityStrip";
import { renderKicePyramid } from "./pyramid";
import { renderKiceReactionPath } from "./reactionPath";
import { renderKiceScatter } from "./scatter";
import { renderKiceSpectrum } from "./spectrum";
import { renderKiceTable } from "./table";
import { renderKiceTernary } from "./ternary";
import { renderKiceTreemap } from "./treemap";
import { renderKiceTSDiagram } from "./tsDiagram";
import { renderKiceWindBarb } from "./windBarb";

export function renderLeafChart(spec: KiceLeafSpec, defs: DefsRegistry, embedded: boolean): RenderChartResult {
  switch (spec.type) {
    case "kice-combo":
      return renderKiceCombo(spec, defs, embedded);
    case "kice-bar":
      return renderKiceBar(spec, defs, embedded);
    case "kice-line":
      return renderKiceLine(spec, defs, embedded);
    case "kice-scatter":
      return renderKiceScatter(spec, defs, embedded);
    case "kice-pyramid":
      return renderKicePyramid(spec, defs, embedded);
    case "kice-pie":
      return renderKicePie(spec, defs, embedded);
    case "kice-phase":
      return renderKicePhase(spec, defs, embedded);
    case "kice-energy-level":
      return renderKiceEnergyLevel(spec, defs, embedded);
    case "kice-polar":
      return renderKicePolar(spec, defs, embedded);
    case "kice-contour":
      return renderKiceContour(spec, defs, embedded);
    case "kice-ts-diagram":
      return renderKiceTSDiagram(spec, defs, embedded);
    case "kice-wind-barb":
      return renderKiceWindBarb(spec, defs, embedded);
    case "kice-spectrum":
      return renderKiceSpectrum(spec, defs, embedded);
    case "kice-number-line":
      return renderKiceNumberLine(spec, defs, embedded);
    case "kice-reaction-path":
      return renderKiceReactionPath(spec, defs, embedded);
    case "kice-ternary":
      return renderKiceTernary(spec, defs, embedded);
    case "kice-area":
      return renderKiceArea(spec, defs, embedded);
    case "kice-energy-band":
      return renderKiceEnergyBand(spec, defs, embedded);
    case "kice-elevation-zone":
      return renderKiceElevationZone(spec, defs, embedded);
    case "kice-treemap":
      return renderKiceTreemap(spec, defs, embedded);
    case "kice-polarity-strip":
      return renderKicePolarityStrip(spec, defs, embedded);
    case "kice-table":
      return renderKiceTable(spec, defs, embedded);
  }
}

export function renderKicePanel(spec: KicePanelSpec, defs = new DefsRegistry()): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 10;
  const gap = spec.gap ?? 20;
  const cols = Math.max(1, spec.columns ?? spec.panels.length);
  const chrome = measureChrome(spec, theme);

  // Render each child panel embedded, inheriting parent theme if child omits its own
  const rendered = spec.panels.map((child) => {
    const childSpec: KiceLeafSpec = {
      ...child,
      theme: child.theme ?? spec.theme,
      padding: child.padding ?? 8,
    };
    return renderLeafChart(childSpec, defs, true);
  });

  const rows = Math.ceil(rendered.length / cols);
  const colWidths = new Array<number>(cols).fill(0);
  const rowHeights = new Array<number>(rows).fill(0);

  rendered.forEach((r, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    colWidths[col] = Math.max(colWidths[col], r.width);
    rowHeights[row] = Math.max(rowHeights[row], r.height);
  });

  const totalW = spec.width ?? pad * 2 + colWidths.reduce((a, b) => a + b, 0) + gap * Math.max(0, cols - 1);
  const contentH = rowHeights.reduce((a, b) => a + b, 0) + gap * Math.max(0, rows - 1);
  const totalH = spec.height ?? pad * 2 + chrome.topTitleH + contentH + chrome.bottomFooterH;

  const body: SvgChild[] = [];
  let curY = pad + chrome.topTitleH;

  for (let row = 0; row < rows; row++) {
    let curX = pad;
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const item = rendered[idx];
      if (item) {
        const dx = curX + (colWidths[col] - item.width) / 2;
        const dy = curY;
        body.push(el("g", { transform: `translate(${dx}, ${dy})` }, item.node));
      }
      curX += colWidths[col] + gap;
    }
    curY += rowHeights[row] + gap;
  }

  return {
    node: buildKiceDocument({ width: totalW, height: totalH, spec, theme, defs, body, embedded: false }),
    width: totalW,
    height: totalH,
  };
}
