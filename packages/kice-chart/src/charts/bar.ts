/**
 * kice-bar: Categorical Comparison Bars + Stacked / 100% Composition Bars
 * Covers KICE references: 범주 비교 막대 (101), 누적 막대·구성비 띠 (54)
 */

import { renderAnnotationsOver, renderAnnotationsUnder } from "../core/annotations";
import {
  buildKiceDocument,
  measureChrome,
  measureYAxisMargin,
  renderCategoryXAxis,
  renderNumericXAxis,
  renderNumericYAxis,
  renderPlotBorder,
  resolveTicks,
  type PlotRect,
} from "../core/frame";
import { insideLegendCoords, measureLegendBox, renderLegendBox } from "../core/legend";
import { DEFAULT_BAR_FILLS, resolveFill } from "../core/patterns";
import { extent, niceDomain, scaleBand, scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, measureText, richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceBarSpec, KiceLegendItem } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKiceBar(spec: KiceBarSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const orientation = spec.orientation ?? "vertical";
  const layout = spec.layout ?? (spec.series.length > 1 ? "grouped" : "grouped");
  const isStacked = layout === "stacked" || layout === "percent";
  const isPercent = layout === "percent";
  const horizontal = orientation === "horizontal";
  const frame = spec.frame ?? "box";
  const pad = spec.padding ?? 8;
  const W = spec.width ?? (horizontal ? 500 : 420);
  const chrome = measureChrome(spec, theme);

  const nCats = spec.categories.length;
  const nSeries = spec.series.length;

  // Compute numeric value range
  const totals: number[] = [];
  const allVals: number[] = [];
  for (let ci = 0; ci < nCats; ci++) {
    let posSum = 0;
    let negSum = 0;
    for (const s of spec.series) {
      const v = s.values[ci] ?? 0;
      allVals.push(v);
      if (v >= 0) posSum += v;
      else negSum += v;
    }
    totals.push(posSum, negSum);
  }

  const valAxisSpec = horizontal ? spec.xAxis : spec.yAxis;
  const catAxisSpec = horizontal ? spec.yAxis : spec.xAxis;

  let valDom: [number, number];
  if (isPercent) {
    valDom = [0, 100];
  } else if (valAxisSpec?.domain) {
    valDom = valAxisSpec.domain;
  } else {
    const [lo, hi] = extent(isStacked ? totals : allVals);
    valDom = niceDomain(lo, hi, 5, { zero: valAxisSpec?.zero !== false, step: valAxisSpec?.step });
  }
  if (valAxisSpec?.reverse) valDom = [valDom[1], valDom[0]];

  const valTicks = resolveTicks(scaleLinear(valDom, [0, 100]), valAxisSpec, 5);

  // Legend
  const defaultLegendPos = nSeries > 1 ? (horizontal ? "bottom" : "top-right") : "none";
  const legendPos = spec.legend?.position ?? defaultLegendPos;
  const legendItems: KiceLegendItem[] =
    spec.legend?.items ??
    spec.series.map((s, i) => ({
      label: s.label,
      kind: "bar" as const,
      fill: s.fill ?? (nSeries === 1 ? "solid-light" : DEFAULT_BAR_FILLS[i % DEFAULT_BAR_FILLS.length]),
    }));

  const legendLayout = spec.legend?.layout ?? (legendPos === "bottom" || legendPos === "top" ? "row" : "column");
  const legendPad = { padX: spec.legend?.padX, padY: spec.legend?.padY };
  const legendMetrics = legendPos !== "none" ? measureLegendBox(legendItems, legendLayout, theme, spec.legend?.swatchStyle, legendPad) : { width: 0, height: 0, layout: legendLayout };
  const bottomLegendH = legendPos === "bottom" && legendMetrics.height > 0 ? legendMetrics.height + 6 : 0;
  const topLegendH = legendPos === "top" && legendMetrics.height > 0 ? legendMetrics.height + 6 : 0;

  // Margins
  const maxCatW = Math.max(18, ...spec.categories.map((c) => Math.max(...c.split("\n").map((l) => measureText(l, theme.fontSize.tick)))));
  const maxCatLines = Math.max(
    1,
    ...spec.categories.map((c) => Math.max(...c.split("\t").map((col) => col.split("\n").length))),
  );
  const leftM = horizontal
    ? pad + maxCatW + 10
    : pad + measureYAxisMargin(valTicks, valAxisSpec, theme);
  const rightUnitW = horizontal && valAxisSpec?.unit ? measureText(valAxisSpec.unit, theme.fontSize.unit) + 12 : !horizontal && catAxisSpec?.unit ? measureText(catAxisSpec.unit, theme.fontSize.unit) + 12 : 14;
  const rightM = pad + Math.max(frame === "axes" ? 16 : 10, rightUnitW);
  const topUnitH = !horizontal && valAxisSpec?.unit ? theme.fontSize.unit + 12 : frame === "axes" ? 18 : 6;
  const topM = pad + chrome.topTitleH + topLegendH + topUnitH;
  const xTickAreaH = horizontal
    ? (valAxisSpec?.hideLabels ? 6 : 22) + (valAxisSpec?.label ? 18 : 0)
    : (catAxisSpec?.hideLabels ? 6 : 16 + (maxCatLines - 1) * (theme.fontSize.tick * 1.15) + 6) + (catAxisSpec?.label ? 18 : 0);
  const bottomM = pad + xTickAreaH + bottomLegendH + chrome.bottomFooterH;

  const autoPlotH = horizontal ? Math.max(110, nCats * 46) : 175;
  const H = spec.height ?? Math.round(topM + autoPlotH + bottomM);
  const plot: PlotRect = {
    x: leftM,
    y: topM,
    w: Math.max(80, W - leftM - rightM),
    h: Math.max(70, H - topM - bottomM),
  };

  const body: SvgChild[] = [];
  const valScale = horizontal
    ? scaleLinear(valDom, [plot.x, plot.x + plot.w])
    : scaleLinear(valDom, [plot.y + plot.h, plot.y]);
  const catScale = horizontal
    ? scaleBand(spec.categories, [plot.y, plot.y + plot.h], 0.36, 0.28)
    : scaleBand(spec.categories, [plot.x, plot.x + plot.w], 0.42, 0.32);

  const xToPx = (x: number | string) => {
    if (horizontal) return valScale(Number(x));
    return typeof x === "string" ? catScale.center(x) : catScale.center(spec.categories[x] ?? "");
  };
  const yToPx = (y: number) => (horizontal ? catScale.center(spec.categories[y] ?? "") : valScale(y));

  body.push(
    ...renderAnnotationsUnder(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xToPx,
      yToPx,
      theme,
      defs,
    }),
  );

  // Grid & axes
  const axisNodes: SvgElement[] = [];
  if (horizontal) {
    const xRendered = renderNumericXAxis({ scale: valScale, ticks: valTicks, axis: valAxisSpec, plot, frame, theme, defs });
    body.push(el("g", { class: "kc-grid" }, xRendered.grid));
    axisNodes.push(...xRendered.axis);
    // Horizontal category labels on left + inward separators
    spec.categories.forEach((cat, ci) => {
      const cy = catScale.center(cat);
      if (cy === undefined) return;
      axisNodes.push(
        richText(cat, {
          x: plot.x - 8,
          y: cy,
          anchor: "end",
          baseline: "central",
          size: theme.fontSize.axisLabel,
          voice: catAxisSpec?.labelVoice ?? "gothic",
          theme,
        }),
      );
      if (ci < nCats - 1) {
        const sepY = (catScale(cat) ?? 0) + catScale.bandwidth + (catScale.step - catScale.bandwidth) / 2;
        axisNodes.push(
          el("line", {
            x1: crisp(plot.x),
            y1: crisp(sepY),
            x2: crisp(plot.x) + 4,
            y2: crisp(sepY),
            stroke: theme.ink,
            "stroke-width": theme.stroke.tick,
          }),
        );
      }
    });
  } else {
    const yRendered = renderNumericYAxis({ scale: valScale, ticks: valTicks, axis: valAxisSpec, side: "left", plot, frame, theme, defs });
    body.push(el("g", { class: "kc-grid" }, yRendered.grid));
    axisNodes.push(...yRendered.axis);
    axisNodes.push(
      ...renderCategoryXAxis({
        scale: catScale,
        axis: catAxisSpec,
        plot,
        frame,
        theme,
        defs,
        separators: spec.categorySeparators,
      }),
    );
  }

  // Zero baseline for negative values
  const [d0, d1] = valDom;
  const hasNeg = Math.min(d0, d1) < 0 && Math.max(d0, d1) > 0;
  const baseVal = hasNeg ? 0 : Math.min(d0, d1);
  const basePx = valScale(baseVal);

  // Draw bars
  const barNodes: SvgElement[] = [];
  const labelNodes: SvgElement[] = [];
  const barRatio = spec.barWidthRatio ?? 1;

  spec.categories.forEach((cat, ci) => {
    const bandStart = catScale(cat);
    const bandCenter = catScale.center(cat);
    if (bandStart === undefined || bandCenter === undefined) return;
    const bandW = catScale.bandwidth * barRatio;
    const bandOffset = bandCenter - bandW / 2;

    if (isStacked) {
      const rowTotal = spec.series.reduce((acc, s) => acc + Math.abs(s.values[ci] ?? 0), 0) || 1;
      let posAcc = 0;
      let negAcc = 0;

      spec.series.forEach((s, si) => {
        const raw = s.values[ci] ?? 0;
        if (raw === 0) return;
        const v = isPercent ? (raw / rowTotal) * 100 : raw;
        const v0 = v >= 0 ? posAcc : negAcc;
        const v1 = v0 + v;
        if (v >= 0) posAcc = v1;
        else negAcc = v1;

        const fill = resolveFill(s.fill ?? DEFAULT_BAR_FILLS[si % DEFAULT_BAR_FILLS.length], defs, theme, si);
        const p0 = valScale(v0);
        const p1 = valScale(v1);

        if (horizontal) {
          const rx = Math.min(p0, p1);
          const rw = Math.abs(p1 - p0);
          barNodes.push(
            el("rect", {
              x: crisp(rx),
              y: crisp(bandOffset),
              width: rw,
              height: bandW,
              fill,
              stroke: theme.ink,
              "stroke-width": theme.stroke.barOutline,
            }),
          );
          if (spec.showValues && rw > 22) {
            labelNodes.push(
              richText(formatKiceNumber(v, isPercent ? 1 : undefined), {
                x: rx + rw / 2,
                y: bandCenter,
                anchor: "middle",
                size: theme.fontSize.dataLabel - 1.5,
                theme,
                halo: true,
              }),
            );
          }
        } else {
          const ry = Math.min(p0, p1);
          const rh = Math.abs(p1 - p0);
          barNodes.push(
            el("rect", {
              x: crisp(bandOffset),
              y: crisp(ry),
              width: bandW,
              height: rh,
              fill,
              stroke: theme.ink,
              "stroke-width": theme.stroke.barOutline,
            }),
          );
          if (spec.showValues && rh > 15) {
            labelNodes.push(
              richText(formatKiceNumber(v, isPercent ? 1 : undefined), {
                x: bandCenter,
                y: ry + rh / 2,
                anchor: "middle",
                size: theme.fontSize.dataLabel - 1.5,
                theme,
                halo: true,
              }),
            );
          }
        }
      });
    } else {
      const gap = nSeries > 1 ? 2 : 0;
      const subW = (bandW - gap * (nSeries - 1)) / Math.max(1, nSeries);
      spec.series.forEach((s, si) => {
        const v = s.values[ci] ?? 0;
        const fill = resolveFill(s.fill ?? (nSeries === 1 ? "solid-light" : DEFAULT_BAR_FILLS[si % DEFAULT_BAR_FILLS.length]), defs, theme, si);
        const p1 = valScale(v);
        const pos = bandOffset + si * (subW + gap);

        if (horizontal) {
          const rx = Math.min(basePx, p1);
          const rw = Math.abs(p1 - basePx);
          barNodes.push(
            el("rect", {
              x: crisp(rx),
              y: crisp(pos),
              width: rw,
              height: subW,
              fill,
              stroke: theme.ink,
              "stroke-width": theme.stroke.barOutline,
            }),
          );
          if (spec.showValues) {
            labelNodes.push(
              richText(formatKiceNumber(v), {
                x: p1 + (v >= 0 ? 5 : -5),
                y: pos + subW / 2,
                anchor: v >= 0 ? "start" : "end",
                size: theme.fontSize.dataLabel - 1,
                theme,
              }),
            );
          }
        } else {
          const ry = Math.min(basePx, p1);
          const rh = Math.abs(p1 - basePx);
          barNodes.push(
            el("rect", {
              x: crisp(pos),
              y: crisp(ry),
              width: subW,
              height: rh,
              fill,
              stroke: theme.ink,
              "stroke-width": theme.stroke.barOutline,
            }),
          );
          if (spec.showValues) {
            labelNodes.push(
              richText(formatKiceNumber(v), {
                x: pos + subW / 2,
                y: p1 + (v >= 0 ? -8 : 10),
                anchor: "middle",
                size: theme.fontSize.dataLabel - 1,
                theme,
              }),
            );
          }
        }
      });
    }
  });

  body.push(el("g", { class: "kc-bars" }, barNodes));
  if (labelNodes.length > 0) body.push(el("g", { class: "kc-bar-labels" }, labelNodes));

  if (hasNeg) {
    body.push(
      horizontal
        ? el("line", { x1: crisp(basePx), y1: plot.y, x2: crisp(basePx), y2: plot.y + plot.h, stroke: theme.ink, "stroke-width": theme.stroke.zeroLine })
        : el("line", { x1: plot.x, y1: crisp(basePx), x2: plot.x + plot.w, y2: crisp(basePx), stroke: theme.ink, "stroke-width": theme.stroke.zeroLine }),
    );
  }

  const border = renderPlotBorder(plot, frame, theme);
  if (border) body.push(border);
  body.push(el("g", { class: "kc-axes" }, axisNodes));

  body.push(
    ...renderAnnotationsOver(spec.annotations, {
      plotX: plot.x,
      plotY: plot.y,
      plotW: plot.w,
      plotH: plot.h,
      xToPx,
      yToPx,
      theme,
      defs,
    }),
  );

  if (legendPos !== "none" && legendItems.length > 0) {
    let lx: number;
    let ly: number;
    if (legendPos === "bottom") {
      lx = plot.x + (plot.w - legendMetrics.width) / 2;
      ly = plot.y + plot.h + xTickAreaH + 1;
    } else if (legendPos === "top") {
      lx = plot.x + (plot.w - legendMetrics.width) / 2;
      ly = pad + chrome.topTitleH + 2;
    } else if (legendPos === "right") {
      lx = plot.x + plot.w + 10;
      ly = plot.y + 4;
    } else {
      const c = insideLegendCoords(legendPos, plot, legendMetrics, spec.legend?.inset ?? 5);
      lx = c.x;
      ly = c.y;
    }
    const leg = renderLegendBox({
      items: legendItems,
      x: lx,
      y: ly,
      layout: legendLayout,
      framed: spec.legend?.framed,
      swatchStyle: spec.legend?.swatchStyle,
      voice: spec.legend?.voice,
      padX: spec.legend?.padX,
      padY: spec.legend?.padY,
      theme,
      defs,
    });
    if (leg) body.push(leg);
  }

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
