/**
 * kice-number-line: Single 1D Numeric / Log Axis with Stacked Interval Bands
 * Covers KICE reference: 단일 수치축·구간 표지 (7 refs, e.g. 2023-JUN-physics1-Q03-F01 EM spectrum)
 */

import { buildKiceDocument, measureChrome, normalizeTicks } from "../core/frame";
import { scaleLinear, scaleLog } from "../core/scale";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceNumberLineSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKiceNumberLine(spec: KiceNumberLineSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);
  const W = spec.width ?? 440;

  const maxRow = Math.max(0, ...spec.bands.map((b) => b.row ?? 0));
  const rowH = 34;
  const bandsTotalH = (maxRow + 1) * rowH + 10;
  const topY = pad + chrome.topTitleH + 6;
  const axisY = topY + bandsTotalH;
  const bottomAxisH = 26 + (spec.axisLabel ? 22 : 0);
  const H = spec.height ?? Math.round(axisY + bottomAxisH + chrome.bottomFooterH + pad);

  const x0 = pad + 12;
  const x1 = W - pad - 12;
  const xScale = spec.scale === "log" ? scaleLog(spec.domain, [x0, x1]) : scaleLinear(spec.domain, [x0, x1]);
  const ticks = normalizeTicks(spec.ticks);

  const body: SvgChild[] = [];

  // Interval bands above axis (each band has top rule + bottom rule + centered label)
  const bandNodes: SvgElement[] = [];
  for (const band of spec.bands) {
    const bx0 = xScale(band.from);
    const bx1 = xScale(band.to);
    if (!Number.isFinite(bx0) || !Number.isFinite(bx1)) continue;
    const row = band.row ?? 0;
    const bandBottom = axisY - 14 - row * rowH;
    const bandTop = bandBottom - 24;
    const midX = (bx0 + bx1) / 2;

    bandNodes.push(
      el("line", { x1: bx0, y1: crisp(bandTop), x2: bx1, y2: crisp(bandTop), stroke: theme.ink, "stroke-width": 0.8 }),
      el("line", { x1: bx0, y1: crisp(bandBottom), x2: bx1, y2: crisp(bandBottom), stroke: theme.ink, "stroke-width": 0.8 }),
      richText(band.label, {
        x: midX,
        y: (bandTop + bandBottom) / 2,
        anchor: "middle",
        size: theme.fontSize.dataLabel,
        voice: "gothic",
        theme,
      }),
    );

    // Optional dashed zoom connector down to narrower range on the lower tier
    if (band.zoomRange) {
      const zx0 = xScale(band.zoomRange[0]);
      const zx1 = xScale(band.zoomRange[1]);
      const targetY = axisY - 14 - Math.max(0, row - 1) * rowH - 24;
      bandNodes.push(
        el("line", { x1: bx0, y1: crisp(bandBottom), x2: zx0, y2: crisp(targetY), stroke: theme.ink, "stroke-width": 0.75, "stroke-dasharray": "3 2" }),
        el("line", { x1: bx1, y1: crisp(bandBottom), x2: zx1, y2: crisp(targetY), stroke: theme.ink, "stroke-width": 0.75, "stroke-dasharray": "3 2" }),
      );
    }
  }
  body.push(el("g", { class: "kc-number-line-bands" }, bandNodes));

  // Main horizontal axis with upward major & minor ticks
  const axisNodes: SvgElement[] = [
    el("line", { x1: x0, y1: crisp(axisY), x2: x1, y2: crisp(axisY), stroke: theme.ink, "stroke-width": theme.stroke.axis }),
  ];

  if (spec.minorTicks) {
    for (const mv of spec.minorTicks) {
      const px = xScale(mv);
      if (!Number.isFinite(px)) continue;
      axisNodes.push(el("line", { x1: crisp(px), y1: crisp(axisY), x2: crisp(px), y2: crisp(axisY) - 4.5, stroke: theme.ink, "stroke-width": theme.stroke.tick * 0.85 }));
    }
  }

  for (const t of ticks) {
    const px = xScale(t.value);
    if (!Number.isFinite(px)) continue;
    axisNodes.push(
      el("line", { x1: crisp(px), y1: crisp(axisY), x2: crisp(px), y2: crisp(axisY) - 8, stroke: theme.ink, "stroke-width": theme.stroke.tick }),
      richText(t.label, {
        x: px,
        y: axisY + 15,
        anchor: "middle",
        size: theme.fontSize.tick,
        theme,
      }),
    );
  }

  if (spec.axisLabel) {
    axisNodes.push(
      richText(spec.axisLabel, {
        x: x1,
        y: axisY + 37,
        anchor: "end",
        size: theme.fontSize.axisLabel,
        voice: "gothic",
        theme,
      }),
    );
  }
  body.push(el("g", { class: "kc-number-line-axis" }, axisNodes));

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
