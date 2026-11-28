/**
 * kice-pyramid: Diverging Symmetric Bar / Population Pyramid (Single or Multi-panel)
 * Covers KICE reference: 좌우 대칭 막대·인구 피라미드 (e.g. 2026-SEP-segyeji-Q10-F01)
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { resolveFill } from "../core/patterns";
import { niceStep, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KicePyramidPanel, KicePyramidSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKicePyramid(spec: KicePyramidSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);

  const panels: KicePyramidPanel[] = spec.panels && spec.panels.length > 0 ? spec.panels : [{ rows: spec.rows ?? [] }];
  const nPanels = panels.length;

  // Determine symmetric X max value across all panels
  const allSideVals = panels.flatMap((p) => p.rows.flatMap((r) => [Math.abs(r.left), Math.abs(r.right)]));
  const rawMax = Math.max(...allSideVals, 1);
  const xStep = spec.xStep ?? niceStep(rawMax, 3);
  const maxVal = spec.maxValue ?? Math.ceil(rawMax / xStep) * xStep;

  // Build symmetric X tick values: e.g. [0, 4, 8, 12]
  const halfTicks: number[] = [];
  for (let v = 0, i = 0; v <= maxVal + xStep * 1e-6 && i < 20; v += xStep, i++) {
    halfTicks.push(Number(v.toPrecision(10)));
  }

  const leftFill = resolveFill(spec.leftFill ?? "solid-mid", defs, theme, 0);
  const rightFill = resolveFill(spec.rightFill ?? "solid-white", defs, theme, 3);
  const leftLabel = spec.leftLabel ?? "남";
  const rightLabel = spec.rightLabel ?? "여";
  const yUnit = spec.yUnit ?? "(세)";
  const xUnit = spec.xUnit ?? "(%)";

  const hasPanelTitle = panels.some((p) => Boolean(p.title));
  const panelGap = 24;
  const leftAxisW = 28;
  const W = spec.width ?? (nPanels === 1 ? 260 : nPanels * 215 + (nPanels - 1) * panelGap + pad * 2);

  const topM = pad + chrome.topTitleH + (hasPanelTitle ? 18 : 0) + 18;
  const bottomXArea = 38;
  const bottomM = pad + bottomXArea + chrome.bottomFooterH;
  const plotH = Math.max(130, (spec.height ? spec.height - topM - bottomM : 175));
  const H = spec.height ?? Math.round(topM + plotH + bottomM);

  const totalInnerW = W - pad * 2 - panelGap * (nPanels - 1);
  const slotW = totalInnerW / nPanels;
  const plotW = Math.max(80, slotW - leftAxisW - 10);

  const body: SvgChild[] = [];

  panels.forEach((panel, pi) => {
    const slotX = pad + pi * (slotW + panelGap);
    const px = slotX + leftAxisW;
    const py = topM;
    const centerX = px + plotW / 2;
    const halfW = plotW / 2;

    const xLeftScale = scaleLinear([0, maxVal], [centerX, px]);
    const xRightScale = scaleLinear([0, maxVal], [centerX, px + plotW]);

    const rows = panel.rows;
    const nRows = rows.length;
    const yMax = spec.yMax ?? (nRows > 0 && rows[nRows - 1].yValue !== undefined ? rows[nRows - 1].yValue! + (rows.length > 1 && rows[0].yValue !== undefined ? rows[1].yValue! - rows[0].yValue! : 5) : nRows);
    const yMin = rows.length > 0 && rows[0].yValue !== undefined ? rows[0].yValue : 0;
    const yScale = scaleLinear([yMin, yMax], [py + plotH, py]);

    const panelNodes: SvgElement[] = [];

    if (panel.title) {
      panelNodes.push(
        richText(panel.title, {
          x: centerX,
          y: py - 24,
          anchor: "middle",
          size: theme.fontSize.title - 1,
          theme,
        }),
      );
    }

    // Y-axis unit above left spine
    if (yUnit) {
      panelNodes.push(
        richText(yUnit, {
          x: px - 6,
          y: py - 12,
          anchor: "middle",
          size: theme.fontSize.unit - 0.5,
          theme,
        }),
      );
    }

    // Bars (bottom-to-top)
    rows.forEach((row, ri) => {
      const bandLo = row.yValue !== undefined ? row.yValue : ri;
      const bandHi =
        ri < nRows - 1 && rows[ri + 1].yValue !== undefined
          ? rows[ri + 1].yValue!
          : row.yValue !== undefined
            ? yMax
            : ri + 1;
      const yBottom = yScale(bandLo);
      const yTop = yScale(bandHi);
      const barH = Math.max(1, Math.abs(yBottom - yTop));

      if (row.left > 0) {
        const lx = xLeftScale(row.left);
        panelNodes.push(
          el("rect", {
            x: crisp(lx),
            y: crisp(Math.min(yTop, yBottom)),
            width: Math.max(0.5, centerX - lx),
            height: barH,
            fill: leftFill,
            stroke: theme.ink,
            "stroke-width": theme.stroke.barOutline * 0.9,
          }),
        );
      }
      if (row.right > 0) {
        const rx = xRightScale(row.right);
        panelNodes.push(
          el("rect", {
            x: crisp(centerX),
            y: crisp(Math.min(yTop, yBottom)),
            width: Math.max(0.5, rx - centerX),
            height: barH,
            fill: rightFill,
            stroke: theme.ink,
            "stroke-width": theme.stroke.barOutline * 0.9,
          }),
        );
      }
    });

    // Left vertical spine + bottom horizontal spine + center 0-axis
    panelNodes.push(
      el("line", { x1: crisp(px), y1: py, x2: crisp(px), y2: py + plotH, stroke: theme.ink, "stroke-width": theme.stroke.axis }),
      el("line", { x1: px, y1: crisp(py + plotH), x2: px + plotW, y2: crisp(py + plotH), stroke: theme.ink, "stroke-width": theme.stroke.axis }),
      el("line", { x1: crisp(centerX), y1: py, x2: crisp(centerX), y2: py + plotH, stroke: theme.ink, "stroke-width": theme.stroke.axis * 0.95 }),
    );

    // Y ticks along left spine
    const yMajorTicks = spec.yTicks ?? (nRows > 0 && rows[0].yValue !== undefined ? [0, 20, 40, 60, 80].filter((v) => v >= yMin && v <= yMax) : rows.map((_, i) => i));
    const majorSet = new Set(yMajorTicks);

    // Draw minor ticks for every row band if using numeric ages
    if (rows.length > 0 && rows[0].yValue !== undefined) {
      for (const row of rows) {
        const ty = yScale(row.yValue!);
        const isMajor = majorSet.has(row.yValue!);
        panelNodes.push(
          el("line", {
            x1: crisp(px),
            y1: crisp(ty),
            x2: crisp(px) + (isMajor ? 4.5 : 2.8),
            y2: crisp(ty),
            stroke: theme.ink,
            "stroke-width": isMajor ? theme.stroke.tick : theme.stroke.tick * 0.75,
          }),
        );
      }
      // Top cap tick at yMax
      panelNodes.push(
        el("line", {
          x1: crisp(px),
          y1: crisp(yScale(yMax)),
          x2: crisp(px) + 2.8,
          y2: crisp(yScale(yMax)),
          stroke: theme.ink,
          "stroke-width": theme.stroke.tick * 0.75,
        }),
      );
    }

    for (const v of yMajorTicks) {
      const ty = yScale(v);
      panelNodes.push(
        richText(formatKiceNumber(v), {
          x: px - 5,
          y: v === yMin ? ty - 3 : ty,
          anchor: "end",
          baseline: "central",
          size: theme.fontSize.tick - 0.5,
          theme,
        }),
      );
    }

    // X ticks (symmetric left & right + minor midpoint ticks)
    for (let i = 0; i < halfTicks.length; i++) {
      const tv = halfTicks[i];
      if (tv === 0) {
        panelNodes.push(
          richText("0", {
            x: centerX,
            y: py + plotH + 12,
            anchor: "middle",
            size: theme.fontSize.tick - 0.5,
            theme,
          }),
        );
      } else {
        const lx = xLeftScale(tv);
        const rx = xRightScale(tv);
        for (const tx of [lx, rx]) {
          panelNodes.push(
            el("line", {
              x1: crisp(tx),
              y1: crisp(py + plotH),
              x2: crisp(tx),
              y2: crisp(py + plotH) - 4,
              stroke: theme.ink,
              "stroke-width": theme.stroke.tick,
            }),
            richText(formatKiceNumber(tv), {
              x: tx,
              y: py + plotH + 12,
              anchor: "middle",
              size: theme.fontSize.tick - 0.5,
              theme,
            }),
          );
        }
      }
      // Half-step minor tick
      if (i < halfTicks.length - 1) {
        const mid = (tv + halfTicks[i + 1]) / 2;
        for (const tx of [xLeftScale(mid), xRightScale(mid)]) {
          panelNodes.push(
            el("line", {
              x1: crisp(tx),
              y1: crisp(py + plotH),
              x2: crisp(tx),
              y2: crisp(py + plotH) - 2.6,
              stroke: theme.ink,
              "stroke-width": theme.stroke.tick * 0.75,
            }),
          );
        }
      }
    }

    // 남 / 여 labels and (%) unit
    panelNodes.push(
      richText(leftLabel, {
        x: px + halfW * 0.5,
        y: py + plotH + 26,
        anchor: "middle",
        size: theme.fontSize.axisLabel - 0.5,
        voice: "gothic",
        theme,
      }),
      richText(rightLabel, {
        x: centerX + halfW * 0.5,
        y: py + plotH + 26,
        anchor: "middle",
        size: theme.fontSize.axisLabel - 0.5,
        voice: "gothic",
        theme,
      }),
    );
    if (xUnit) {
      panelNodes.push(
        richText(xUnit, {
          x: px + plotW + 2,
          y: py + plotH + 26,
          anchor: "end",
          size: theme.fontSize.unit - 1,
          theme,
        }),
      );
    }

    body.push(el("g", { class: "kc-pyramid-panel" }, panelNodes));
  });

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
