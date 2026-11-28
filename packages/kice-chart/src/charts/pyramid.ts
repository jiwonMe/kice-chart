/**
 * kice-pyramid: Diverging Symmetric Bar / Population Pyramid (Single or Multi-panel)
 * Covers KICE reference: 좌우 대칭 막대·인구 피라미드 (e.g. 2026-SEP-segyeji-Q10-F01)
 */

import { buildKiceChromeNodes, buildKiceDocument, measureChrome } from "../core/frame";
import { resolveFill } from "../core/patterns";
import { niceStep, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, measureText, richText, stripMarkup } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KicePyramidPanel, KicePyramidSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export interface KicePyramidBar {
  key: string;
  pi: number;
  ri: number;
  side: -1 | 1;
  panelTitle: string;
  panelRichTitle: string;
  rowLabel: string;
  rowRichLabel: string;
  sideLabel: string;
  leftLabel: string;
  leftRichLabel: string;
  rightLabel: string;
  rightRichLabel: string;
  value: number;
  leftValue: number;
  rightValue: number;
  leftFill: string;
  rightFill: string;
  /** Origin X (center spine or gutter edge) */
  origin: number;
  /** Target tip X */
  tip: number;
  y: number;
  height: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  /** Static AST draw rect (exact coordinates used by static SVG renderer) */
  rectX: number;
  rectWidth: number;
  /** Value label placed at tip (categorical layout) */
  labelNodes: SvgElement[];
  hitBox: { x: number; y: number; width: number; height: number };
  formatted: string;
  leftFormatted: string;
  rightFormatted: string;
}

export interface KicePyramidPanelLayout {
  pi: number;
  title: string;
  className: string;
  underlayNodes: SvgElement[];
  /** Per-row gutter label nodes for categorical pyramids, indexed by `ri` */
  rowLabelNodes: (SvgElement | undefined)[];
  bars: KicePyramidBar[];
  overlayNodes: SvgElement[];
}

export interface KicePyramidLayout {
  spec: KicePyramidSpec;
  theme: KiceTheme;
  width: number;
  height: number;
  categorical: boolean;
  panels: KicePyramidPanelLayout[];
  bars: KicePyramidBar[];
  defsNodes: SvgElement[];
  headerNodes: SvgChild[];
  footerNodes: SvgChild[];
}

function normalizeRichLabel(s: string): string {
  return s.replace(/[\t\n]+/g, " ").replace(/\s+/g, " ").trim();
}

function cleanLabel(s: string): string {
  return stripMarkup(normalizeRichLabel(s));
}

function cleanUnit(unit?: string): string {
  if (!unit) return "";
  const stripped = stripMarkup(unit).trim();
  const m = /^\((.+)\)$/.exec(stripped);
  return m ? m[1].trim() : stripped;
}

export function computeKicePyramidLayout(spec: KicePyramidSpec, defs = new DefsRegistry(), embedded = false): KicePyramidLayout {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);

  const panels: KicePyramidPanel[] = spec.panels && spec.panels.length > 0 ? spec.panels : [{ rows: spec.rows ?? [] }];
  const nPanels = panels.length;

  const allSideVals = panels.flatMap((p) => p.rows.flatMap((r) => [Math.abs(r.left), Math.abs(r.right)]));
  const rawMax = Math.max(...allSideVals, 1);
  const xStep = spec.xStep ?? niceStep(rawMax, 3);
  const maxVal = spec.maxValue ?? Math.ceil(rawMax / xStep) * xStep;

  const halfTicks: number[] = [];
  for (let v = 0, i = 0; v <= maxVal + xStep * 1e-6 && i < 20; v += xStep, i++) {
    halfTicks.push(Number(v.toPrecision(10)));
  }

  const leftFill = resolveFill(spec.leftFill ?? "solid-mid", defs, theme, 0);
  const rightFill = resolveFill(spec.rightFill ?? "solid-white", defs, theme, 3);
  const categorical = spec.layout === "categorical";
  const leftLabel = spec.leftLabel ?? (categorical ? "" : "남");
  const rightLabel = spec.rightLabel ?? (categorical ? "" : "여");
  const valueLabel = (v: number) => formatKiceNumber(v) + (spec.valueSuffix ?? "");
  const gutter = categorical ? Math.max(24, ...panels.flatMap((p) => p.rows.map((r) => measureText(r.label, theme.fontSize.axisLabel) + 16))) : 0;
  const tipMargin = categorical ? Math.max(0, ...allSideVals.map((v) => measureText(valueLabel(v), theme.fontSize.dataLabel))) + 6 : 0;
  const categoryRows = Math.max(1, ...panels.map((p) => p.rows.length)) + 0.7;
  const yUnit = spec.yUnit ?? "(세)";
  const xUnit = spec.xUnit ?? "(%)";
  const cleanXUnit = spec.valueSuffix ? spec.valueSuffix : cleanUnit(categorical ? "" : xUnit);
  const fmtTip = (v: number) => {
    const num = formatKiceNumber(v);
    if (spec.valueSuffix) return `${num}${spec.valueSuffix}`;
    return cleanXUnit ? `${num} ${cleanXUnit}` : num;
  };

  const hasPanelTitle = panels.some((p) => Boolean(p.title));
  const panelGap = 24;
  const leftAxisW = 28;
  const W = spec.width ?? (categorical ? 360 * nPanels + (nPanels - 1) * panelGap : nPanels === 1 ? 260 : nPanels * 215 + (nPanels - 1) * panelGap + pad * 2);

  const topM = pad + chrome.topTitleH + (hasPanelTitle ? 18 : 0) + (categorical ? 2 : 18);
  const bottomXArea = categorical ? theme.fontSize.axisLabel + 5 : 38;
  const bottomM = pad + bottomXArea + chrome.bottomFooterH;
  const plotH = categorical
    ? Math.max(1, spec.height ? spec.height - topM - bottomM : 32 * categoryRows)
    : Math.max(130, spec.height ? spec.height - topM - bottomM : 175);
  const H = spec.height ?? Math.round(topM + plotH + bottomM);

  const totalInnerW = W - pad * 2 - panelGap * (nPanels - 1);
  const slotW = totalInnerW / nPanels;
  const plotW = Math.max(80, slotW - leftAxisW - 10);

  const panelLayouts: KicePyramidPanelLayout[] = [];
  const allBars: KicePyramidBar[] = [];

  panels.forEach((panel, pi) => {
    const slotX = pad + pi * (slotW + panelGap);
    const panelRichTitle = panel.title ? normalizeRichLabel(panel.title) : "";
    const panelTitle = panel.title ? cleanLabel(panel.title) : "";

    if (categorical) {
      const underlayNodes: SvgElement[] = [];
      const rowLabelNodes: (SvgElement | undefined)[] = [];
      const overlayNodes: SvgElement[] = [];
      const bars: KicePyramidBar[] = [];
      const center = slotX + slotW / 2;
      const half = Math.max(1, (slotW - gutter) / 2 - tipMargin);
      const length = scaleLinear([0, maxVal], [0, half]);
      const band = plotH / categoryRows;
      const label = (s: string, x: number, y: number, size: number, anchor: "middle" | "start" | "end" = "middle") =>
        richText(s, { x, y, size, anchor, baseline: "central", theme });

      if (panel.title) underlayNodes.push(label(panel.title, center, topM - 12, theme.fontSize.title));

      for (const [ri, row] of panel.rows.entries()) {
        const y = topM + (ri + 0.85) * band;
        rowLabelNodes[ri] = label(row.label, center, y, theme.fontSize.axisLabel);
        const pairFill = row.fill ? resolveFill(row.fill, defs, theme) : undefined;
        const rowLeftFill = pairFill ?? leftFill;
        const rowRightFill = pairFill ?? rightFill;
        const rowRichName = normalizeRichLabel(row.label);
        const rowName = cleanLabel(row.label);
        const lRich = normalizeRichLabel(leftLabel) || "좌";
        const rRich = normalizeRichLabel(rightLabel) || "우";
        const lLabel = cleanLabel(leftLabel) || "좌";
        const rLabel = cleanLabel(rightLabel) || "우";

        for (const side of [-1, 1] as const) {
          const origin = crisp(center + (side * gutter) / 2);
          const v = side < 0 ? row.left : row.right;
          const w = length(v);
          const tip = origin + side * w;
          const lbl = label(valueLabel(v), tip + side * 4, y, theme.fontSize.dataLabel, side < 0 ? "end" : "start");
          const barY = y - band / 4;
          const barH = band / 2;
          const outer = slotX + (side < 0 ? 0 : slotW);
          const bar: KicePyramidBar = {
            key: `${pi}|${ri}|${side < 0 ? "L" : "R"}`,
            pi,
            ri,
            side,
            panelTitle,
            panelRichTitle,
            rowLabel: rowName,
            rowRichLabel: rowRichName,
            sideLabel: side < 0 ? lLabel : rLabel,
            leftLabel: lLabel,
            leftRichLabel: lRich,
            rightLabel: rLabel,
            rightRichLabel: rRich,
            value: v,
            leftValue: row.left,
            rightValue: row.right,
            leftFill: rowLeftFill,
            rightFill: rowRightFill,
            origin,
            tip,
            y: barY,
            height: barH,
            fill: side < 0 ? rowLeftFill : rowRightFill,
            stroke: theme.ink,
            strokeWidth: theme.stroke.barOutline,
            rectX: Math.min(origin, tip),
            rectWidth: w,
            labelNodes: [lbl],
            hitBox: {
              x: Math.min(origin, outer),
              y: y - band / 2,
              width: Math.abs(outer - origin),
              height: band,
            },
            formatted: fmtTip(v),
            leftFormatted: fmtTip(row.left),
            rightFormatted: fmtTip(row.right),
          };
          bars.push(bar);
          allBars.push(bar);
        }
      }

      const bottom = topM + plotH;
      for (const side of [-1, 1] as const) {
        const origin = crisp(center + (side * gutter) / 2);
        const outer = slotX + (side < 0 ? 0 : slotW);
        overlayNodes.push(el("path", { d: `M ${origin} ${crisp(topM)} V ${crisp(bottom)} H ${outer}`, fill: "none", stroke: theme.ink, "stroke-width": theme.stroke.axis }));
        const caption = side < 0 ? leftLabel : rightLabel;
        if (caption) overlayNodes.push(label(caption, (outer + origin) / 2, bottom + theme.fontSize.axisLabel * 0.75 + 2, theme.fontSize.axisLabel));
      }

      panelLayouts.push({
        pi,
        title: panelTitle,
        className: "kc-pyramid-panel kc-categorical",
        underlayNodes,
        rowLabelNodes,
        bars,
        overlayNodes,
      });
      return;
    }

    const px = slotX + leftAxisW;
    const py = topM;
    const centerX = px + plotW / 2;
    const halfW = plotW / 2;

    const xLeftScale = scaleLinear([0, maxVal], [centerX, px]);
    const xRightScale = scaleLinear([0, maxVal], [centerX, px + plotW]);

    const rows = panel.rows;
    const nRows = rows.length;
    const yMax =
      spec.yMax ??
      (nRows > 0 && rows[nRows - 1].yValue !== undefined
        ? rows[nRows - 1].yValue! + (rows.length > 1 && rows[0].yValue !== undefined ? rows[1].yValue! - rows[0].yValue! : 5)
        : nRows);
    const yMin = rows.length > 0 && rows[0].yValue !== undefined ? rows[0].yValue : 0;
    const yScale = scaleLinear([yMin, yMax], [py + plotH, py]);

    const underlayNodes: SvgElement[] = [];
    const overlayNodes: SvgElement[] = [];
    const bars: KicePyramidBar[] = [];

    if (panel.title) {
      underlayNodes.push(
        richText(panel.title, {
          x: centerX,
          y: py - 24,
          anchor: "middle",
          size: theme.fontSize.title - 1,
          theme,
        }),
      );
    }

    if (yUnit) {
      underlayNodes.push(
        richText(yUnit, {
          x: px - 6,
          y: py - 12,
          anchor: "middle",
          size: theme.fontSize.unit - 0.5,
          theme,
        }),
      );
    }

    const lRich = normalizeRichLabel(leftLabel) || "남";
    const rRich = normalizeRichLabel(rightLabel) || "여";
    const lLabel = cleanLabel(leftLabel) || "남";
    const rLabel = cleanLabel(rightLabel) || "여";

    rows.forEach((row, ri) => {
      const rowFill = row.fill ? resolveFill(row.fill, defs, theme) : undefined;
      const rowLeftFill = rowFill ?? leftFill;
      const rowRightFill = rowFill ?? rightFill;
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
      const barY = crisp(Math.min(yTop, yBottom));
      const rowRichName = normalizeRichLabel(row.label);
      const rowName = cleanLabel(row.label);

      if (row.left > 0) {
        const lx = xLeftScale(row.left);
        const w = Math.max(0.5, centerX - lx);
        const bar: KicePyramidBar = {
          key: `${pi}|${ri}|L`,
          pi,
          ri,
          side: -1,
          panelTitle,
          panelRichTitle,
          rowLabel: rowName,
          rowRichLabel: rowRichName,
          sideLabel: lLabel,
          leftLabel: lLabel,
          leftRichLabel: lRich,
          rightLabel: rLabel,
          rightRichLabel: rRich,
          value: row.left,
          leftValue: row.left,
          rightValue: row.right,
          leftFill: rowLeftFill,
          rightFill: rowRightFill,
          origin: centerX,
          tip: lx,
          y: barY,
          height: barH,
          fill: rowLeftFill,
          stroke: theme.ink,
          strokeWidth: theme.stroke.barOutline * 0.9,
          rectX: crisp(lx),
          rectWidth: w,
          labelNodes: [],
          hitBox: { x: px, y: barY, width: halfW, height: barH },
          formatted: fmtTip(row.left),
          leftFormatted: fmtTip(row.left),
          rightFormatted: fmtTip(row.right),
        };
        bars.push(bar);
        allBars.push(bar);
      }

      if (row.right > 0) {
        const rx = xRightScale(row.right);
        const w = Math.max(0.5, rx - centerX);
        const bar: KicePyramidBar = {
          key: `${pi}|${ri}|R`,
          pi,
          ri,
          side: 1,
          panelTitle,
          panelRichTitle,
          rowLabel: rowName,
          rowRichLabel: rowRichName,
          sideLabel: rLabel,
          leftLabel: lLabel,
          leftRichLabel: lRich,
          rightLabel: rLabel,
          rightRichLabel: rRich,
          value: row.right,
          leftValue: row.left,
          rightValue: row.right,
          leftFill: rowLeftFill,
          rightFill: rowRightFill,
          origin: crisp(centerX),
          tip: crisp(centerX) + w,
          y: barY,
          height: barH,
          fill: rowRightFill,
          stroke: theme.ink,
          strokeWidth: theme.stroke.barOutline * 0.9,
          rectX: crisp(centerX),
          rectWidth: w,
          labelNodes: [],
          hitBox: { x: centerX, y: barY, width: halfW, height: barH },
          formatted: fmtTip(row.right),
          leftFormatted: fmtTip(row.left),
          rightFormatted: fmtTip(row.right),
        };
        bars.push(bar);
        allBars.push(bar);
      }
    });

    overlayNodes.push(
      el("line", { x1: crisp(px), y1: py, x2: crisp(px), y2: py + plotH, stroke: theme.ink, "stroke-width": theme.stroke.axis }),
      el("line", { x1: px, y1: crisp(py + plotH), x2: px + plotW, y2: crisp(py + plotH), stroke: theme.ink, "stroke-width": theme.stroke.axis }),
      el("line", { x1: crisp(centerX), y1: py, x2: crisp(centerX), y2: py + plotH, stroke: theme.ink, "stroke-width": theme.stroke.axis * 0.95 }),
    );

    const yMajorTicks = spec.yTicks ?? (nRows > 0 && rows[0].yValue !== undefined ? [0, 20, 40, 60, 80].filter((v) => v >= yMin && v <= yMax) : rows.map((_, i) => i));
    const majorSet = new Set(yMajorTicks);

    if (rows.length > 0 && rows[0].yValue !== undefined) {
      for (const row of rows) {
        const ty = yScale(row.yValue!);
        const isMajor = majorSet.has(row.yValue!);
        overlayNodes.push(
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
      overlayNodes.push(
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
      overlayNodes.push(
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

    for (let i = 0; i < halfTicks.length; i++) {
      const tv = halfTicks[i];
      if (tv === 0) {
        overlayNodes.push(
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
          overlayNodes.push(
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
      if (i < halfTicks.length - 1) {
        const mid = (tv + halfTicks[i + 1]) / 2;
        for (const tx of [xLeftScale(mid), xRightScale(mid)]) {
          overlayNodes.push(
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

    overlayNodes.push(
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
      overlayNodes.push(
        richText(xUnit, {
          x: px + plotW + 2,
          y: py + plotH + 26,
          anchor: "end",
          size: theme.fontSize.unit - 1,
          theme,
        }),
      );
    }

    panelLayouts.push({
      pi,
      title: panelTitle,
      className: "kc-pyramid-panel",
      underlayNodes,
      rowLabelNodes: [],
      bars,
      overlayNodes,
    });
  });

  const { header: headerNodes, footer: footerNodes } = buildKiceChromeNodes({
    width: W,
    height: H,
    spec,
    theme,
    embedded,
  });

  const defsNodes = (defs.toElement()?.children ?? []) as SvgElement[];

  return {
    spec,
    theme,
    width: W,
    height: H,
    categorical,
    panels: panelLayouts,
    bars: allBars,
    defsNodes,
    headerNodes,
    footerNodes,
  };
}

export function renderKicePyramid(spec: KicePyramidSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const layout = computeKicePyramidLayout(spec, defs, embedded);
  const body: SvgChild[] = layout.panels.map((panel) => {
    const nodes: SvgElement[] = [...panel.underlayNodes];
    const emittedRows = new Set<number>();
    for (const bar of panel.bars) {
      if (!emittedRows.has(bar.ri)) {
        emittedRows.add(bar.ri);
        const rowLbl = panel.rowLabelNodes[bar.ri];
        if (rowLbl) nodes.push(rowLbl);
      }
      if (bar.rectWidth > 0) {
        nodes.push(
          el("rect", {
            x: bar.rectX,
            y: bar.y,
            width: bar.rectWidth,
            height: bar.height,
            fill: bar.fill,
            stroke: bar.stroke,
            "stroke-width": bar.strokeWidth,
          }),
        );
      }
      nodes.push(...bar.labelNodes);
    }
    nodes.push(...panel.overlayNodes);
    return el("g", { class: panel.className }, nodes);
  });

  return {
    node: buildKiceDocument({ width: layout.width, height: layout.height, spec, theme: layout.theme, defs, body, embedded }),
    width: layout.width,
    height: layout.height,
  };
}
