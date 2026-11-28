/**
 * kice-table: Crisp Bordered KICE Exam Data Table
 * Composable inside `kice-panel` alongside any chart (e.g. 2023-SEP-hangukji-Q06-F01).
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { measureText, richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceTableSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKiceTable(spec: KiceTableSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);
  const nCols = Math.max(1, spec.headers.length);
  const rowH = spec.rowHeight ?? 30;
  const nRows = 1 + spec.rows.length;

  // Auto-measure natural column widths when colWidths is omitted
  const naturalWidths = Array.from({ length: nCols }, (_, ci) => {
    const headerW = measureText(spec.headers[ci] ?? "", theme.fontSize.dataLabel);
    const maxCellW = Math.max(0, ...spec.rows.map((r) => measureText(r[ci] ?? "", theme.fontSize.dataLabel)));
    return Math.ceil(Math.max(headerW, maxCellW) + 22);
  });

  const weights = spec.colWidths && spec.colWidths.length === nCols ? spec.colWidths : naturalWidths;
  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
  const defaultInnerW = naturalWidths.reduce((a, b) => a + b, 0);
  const W = spec.width ?? pad * 2 + defaultInnerW;
  const innerW = Math.max(80, W - pad * 2);
  const colWs = weights.map((w) => (w / weightSum) * innerW);

  const tableH = nRows * rowH;
  const H = spec.height ?? Math.round(pad * 2 + chrome.topTitleH + tableH + chrome.bottomFooterH);
  const startY = pad + chrome.topTitleH + Math.max(0, (H - pad * 2 - chrome.topTitleH - chrome.bottomFooterH - tableH) / 2);
  const startX = pad;

  const nodes: SvgElement[] = [];

  // Outer border
  nodes.push(
    el("rect", {
      x: crisp(startX),
      y: crisp(startY),
      width: Math.round(innerW),
      height: Math.round(tableH),
      fill: theme.paper,
      stroke: theme.ink,
      "stroke-width": theme.stroke.frame,
    }),
  );

  // Horizontal row dividers
  for (let ri = 1; ri < nRows; ri++) {
    const ry = crisp(startY + ri * rowH);
    nodes.push(el("line", { x1: startX, y1: ry, x2: startX + innerW, y2: ry, stroke: theme.ink, "stroke-width": theme.stroke.barOutline }));
  }

  // Vertical column dividers
  let accX = startX;
  for (let ci = 0; ci < nCols - 1; ci++) {
    accX += colWs[ci];
    nodes.push(el("line", { x1: crisp(accX), y1: startY, x2: crisp(accX), y2: startY + tableH, stroke: theme.ink, "stroke-width": theme.stroke.barOutline }));
  }

  // Header cells
  accX = startX;
  spec.headers.forEach((h, ci) => {
    nodes.push(
      richText(h, {
        x: accX + colWs[ci] / 2,
        y: startY + rowH / 2,
        anchor: "middle",
        size: theme.fontSize.dataLabel,
        voice: spec.headerVoice ?? "gothic",
        theme,
      }),
    );
    accX += colWs[ci];
  });

  // Body cells
  spec.rows.forEach((row, ri) => {
    accX = startX;
    const cy = startY + (ri + 1) * rowH + rowH / 2;
    row.forEach((cell, ci) => {
      if (ci >= nCols) return;
      nodes.push(
        richText(cell, {
          x: accX + colWs[ci] / 2,
          y: cy,
          anchor: "middle",
          size: theme.fontSize.dataLabel,
          voice: spec.cellVoice ?? "serif",
          theme,
        }),
      );
      accX += colWs[ci];
    });
  });

  const body: SvgChild[] = [el("g", { class: "kc-table" }, nodes)];
  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
