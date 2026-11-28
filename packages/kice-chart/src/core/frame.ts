/**
 * KICE Print Coordinate Frame & Document Chrome:
 * - Outer SVG root with crisp paper background and <defs>
 * - Title (〈...〉), sub-figure caption ((가)), footnotes (* ...), leftNote, source ((기상청))
 * - Plot frame ("box" 4-sided closed rectangle vs "axes" L-shaped arrows)
 * - Left/Right Y axes, Bottom/Top X axes, inward/outward major & minor ticks, dashed gridlines
 * - Vertical stacked Korean axis labels & top/end unit tags
 */

import { minorTicksBetween, type BandScale, type LinearScale } from "./scale";
import { registerArrowMarker } from "./patterns";
import { crisp, DefsRegistry, el, serializeSvg, type SvgChild, type SvgElement } from "./svg";
import { formatKiceNumber, measureText, richText, verticalStackText, verticalStackWidth } from "./text";
import type { KiceTheme } from "./theme";
import type { KiceAxisSpec, KiceBaseSpec, KiceFrameStyle, KiceTickSpec } from "../spec/types";

export interface ResolvedTick {
  value: number;
  label: string;
}

export function resolveTicks(scale: LinearScale, axis?: KiceAxisSpec, defaultCount = 5): ResolvedTick[] {
  if (axis?.ticks && axis.ticks.length > 0) {
    return axis.ticks.map((t) =>
      typeof t === "number"
        ? { value: t, label: formatKiceNumber(t, axis.decimals) }
        : { value: t.value, label: t.label },
    );
  }
  const vals = axis?.step
    ? (() => {
        const [d0, d1] = scale.domain;
        const lo = Math.min(d0, d1);
        const hi = Math.max(d0, d1);
        const s = axis.step;
        const out: number[] = [];
        const start = Math.ceil(lo / s - 1e-9) * s;
        for (let v = start, i = 0; v <= hi + s * 1e-9 && i < 200; v += s, i++) {
          const val = Number((Math.round(v / s) * s).toPrecision(12));
          out.push(Object.is(val, -0) ? 0 : val);
        }
        return d0 <= d1 ? out : out.reverse();
      })()
    : scale.ticks(defaultCount);

  return vals.map((v) => ({ value: v, label: formatKiceNumber(v, axis?.decimals) }));
}

export function normalizeTicks(ticks: readonly (number | KiceTickSpec)[], decimals?: number): ResolvedTick[] {
  return ticks.map((t) =>
    typeof t === "number" ? { value: t, label: formatKiceNumber(t, decimals) } : t,
  );
}

export interface PlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ChromeMetrics {
  topTitleH: number;
  bottomFooterH: number;
  footnoteLines: string[];
}

export function measureChrome(spec: KiceBaseSpec, theme: KiceTheme): ChromeMetrics {
  const topTitleH = spec.title ? theme.fontSize.title + 12 : 0;
  const footnoteLines = spec.footnotes ? [...spec.footnotes] : [];
  let bottomFooterH = 0;
  if (spec.caption) bottomFooterH += theme.fontSize.caption + 10;
  if (footnoteLines.length > 0) bottomFooterH += footnoteLines.length * (theme.fontSize.footnote + 5) + 6;
  if (spec.source || spec.leftNote) {
    // If there are footnotes and source, place source on the last footnote row when space permits; otherwise add a row
    if (footnoteLines.length === 0) bottomFooterH += theme.fontSize.footnote + 8;
  }
  return { topTitleH, bottomFooterH, footnoteLines };
}

/** Measure margin needed for a vertical Y-axis (ticks + optional vertical-stacked label) */
export function measureYAxisMargin(ticks: readonly ResolvedTick[], axis: KiceAxisSpec | undefined, theme: KiceTheme): number {
  const fs = theme.fontSize.tick;
  let maxTickW = 0;
  if (!axis?.hideLabels) {
    for (const t of ticks) {
      maxTickW = Math.max(maxTickW, measureText(t.label, fs));
    }
  }
  const tickGap = maxTickW > 0 ? maxTickW + 10 : 6;
  const labelW = axis?.label
    ? axis.verticalStack !== false
      ? verticalStackWidth(axis.label, theme.fontSize.axisLabel) + 12
      : Math.max(...axis.label.split("\n").map((l) => measureText(l, theme.fontSize.axisLabel))) + 10
    : 0;
  const unitW = axis?.unit ? measureText(axis.unit, theme.fontSize.unit) + 6 : 0;
  const total = axis?.label && axis.verticalStack === false ? Math.max(tickGap, labelW, unitW) : Math.max(tickGap + labelW, unitW);
  return Math.ceil(Math.max(18, total));
}

export function renderNumericYAxis(opts: {
  scale: LinearScale;
  ticks: readonly ResolvedTick[];
  axis?: KiceAxisSpec;
  side: "left" | "right";
  plot: PlotRect;
  frame: KiceFrameStyle;
  theme: KiceTheme;
  defs: DefsRegistry;
}): { grid: SvgElement[]; axis: SvgElement[] } {
  const { scale, ticks, axis, side, plot, frame, theme, defs } = opts;
  const isRight = side === "right";
  const axisX = isRight ? plot.x + plot.w : plot.x;
  const tickDir = axis?.tickDir ?? "in";
  const tickLen = tickDir === "none" ? 0 : 3.5;
  const minorLen = tickDir === "none" ? 0 : 2.2;
  const sign = (isRight ? -1 : 1) * (tickDir === "out" ? -1 : 1);

  const gridNodes: SvgElement[] = [];
  const axisNodes: SvgElement[] = [];

  // Major ticks & gridlines
  for (const t of ticks) {
    const py = scale(t.value);
    if (!Number.isFinite(py) || py < plot.y - 1 || py > plot.y + plot.h + 1) continue;
    const cy = crisp(py);
    const onBorder = Math.abs(py - plot.y) < 1 || Math.abs(py - (plot.y + plot.h)) < 1;

    if (axis?.grid && !onBorder) {
      gridNodes.push(
        el("line", {
          x1: plot.x,
          y1: cy,
          x2: plot.x + plot.w,
          y2: cy,
          stroke: theme.grid,
          "stroke-width": theme.stroke.grid,
          "stroke-dasharray": theme.gridDash === "none" ? undefined : theme.gridDash,
        }),
      );
    }

    if (tickLen > 0) {
      axisNodes.push(
        el("line", {
          x1: crisp(axisX),
          y1: cy,
          x2: crisp(axisX) + sign * tickLen,
          y2: cy,
          stroke: theme.ink,
          "stroke-width": theme.stroke.tick,
        }),
      );
    }

    if (!axis?.hideLabels && !(axis?.hideZero && t.value === 0)) {
      axisNodes.push(
        richText(t.label, {
          x: isRight ? axisX + (tickDir === "out" ? tickLen + 5 : 6) : axisX - (tickDir === "out" ? tickLen + 5 : 6),
          y: py,
          anchor: isRight ? "start" : "end",
          baseline: "central",
          size: theme.fontSize.tick,
          theme,
        }),
      );
    }
  }

  // Minor ticks (and optional minor dashed gridlines)
  if (axis?.minorSubdivisions && axis.minorSubdivisions > 1) {
    const minors = minorTicksBetween(
      ticks.map((t) => t.value),
      axis.minorSubdivisions,
    );
    for (const v of minors) {
      const py = scale(v);
      if (!Number.isFinite(py) || py < plot.y || py > plot.y + plot.h) continue;
      if (axis.minorGrid) {
        gridNodes.push(
          el("line", {
            x1: plot.x,
            y1: crisp(py),
            x2: plot.x + plot.w,
            y2: crisp(py),
            stroke: theme.grid,
            "stroke-width": theme.stroke.grid,
            "stroke-dasharray": theme.gridDash === "none" ? undefined : theme.gridDash,
          }),
        );
      }
      if (minorLen > 0) {
        axisNodes.push(
          el("line", {
            x1: crisp(axisX),
            y1: crisp(py),
            x2: crisp(axisX) + sign * minorLen,
            y2: crisp(py),
            stroke: theme.inkMuted,
            "stroke-width": theme.stroke.tick * 0.8,
          }),
        );
      }
    }
  }

  // Axis arrow for open "axes" frame
  if (frame === "axes" && !isRight && axis?.arrow !== false) {
    const arrowId = registerArrowMarker(defs, theme);
    axisNodes.push(
      el("line", {
        x1: crisp(axisX),
        y1: crisp(plot.y + plot.h),
        x2: crisp(axisX),
        y2: crisp(plot.y - 10),
        stroke: theme.ink,
        "stroke-width": theme.stroke.axis,
        "marker-end": `url(#${arrowId})`,
      }),
    );
  }

  // Optional KICE double-wave axis break (≈) near bottom of Y-axis
  if (axis?.axisBreak && !isRight) {
    const by = plot.y + plot.h - 12;
    const ax = crisp(axisX);
    axisNodes.push(
      el("rect", { x: ax - 5, y: by - 4, width: 10, height: 8, fill: theme.paper, stroke: "none" }),
      el("path", {
        d: `M ${ax - 5.5} ${by - 1.5} Q ${ax - 2.5} ${by - 4.5} ${ax} ${by - 1.5} T ${ax + 5.5} ${by - 1.5} M ${ax - 5.5} ${by + 2.2} Q ${ax - 2.5} ${by - 0.8} ${ax} ${by + 2.2} T ${ax + 5.5} ${by + 2.2}`,
        fill: "none",
        stroke: theme.ink,
        "stroke-width": 0.9,
      }),
    );
  }

  // Top-of-axis unit label (e.g. "(℃)", "(mm)", "(%)") centered cleanly over tick column
  if (axis?.unit) {
    axisNodes.push(
      richText(axis.unit, {
        x: isRight ? axisX + 2 : axisX - 2,
        y: plot.y - 15,
        anchor: isRight ? "start" : "end",
        baseline: "central",
        size: theme.fontSize.unit,
        theme,
      }),
    );
  }

  // Vertical-stacked Korean axis title (e.g., 기 / 온 / 차 / 이)
  if (axis?.label) {
    const maxTickW = axis.hideLabels
      ? 0
      : Math.max(0, ...ticks.map((t) => measureText(t.label, theme.fontSize.tick)));
    const labelW = verticalStackWidth(axis.label, theme.fontSize.axisLabel);
    const offset = maxTickW + (tickDir === "out" ? tickLen + 9 : 11) + labelW / 2;
    const lx = isRight ? axisX + offset : axisX - offset;

    if (axis.verticalStack !== false) {
      axisNodes.push(
        verticalStackText(axis.label, {
          x: lx,
          cy: plot.y + plot.h / 2,
          voice: axis.labelVoice,
          theme,
        }),
      );
    } else {
      const lines = axis.label.split("\n");
      const lh = theme.fontSize.axisLabel * 1.25;
      const baseY = plot.y - (axis.unit ? 22 : 4);
      const maxLineW = Math.max(...lines.map((l) => measureText(l, theme.fontSize.axisLabel)));
      const cx = isRight ? axisX + 8 + maxLineW / 2 : axisX - 8 - maxLineW / 2;
      lines.forEach((line, li) => {
        axisNodes.push(
          richText(line, {
            x: cx,
            y: baseY + li * lh,
            anchor: "middle",
            size: theme.fontSize.axisLabel,
            voice: axis.labelVoice,
            theme,
          }),
        );
      });
    }
  }

  return { grid: gridNodes, axis: axisNodes };
}

export function renderNumericXAxis(opts: {
  scale: LinearScale;
  ticks: readonly ResolvedTick[];
  axis?: KiceAxisSpec;
  plot: PlotRect;
  frame: KiceFrameStyle;
  theme: KiceTheme;
  defs: DefsRegistry;
  /** Optional custom axisY override (used when axis.crossZero places X-axis at y=0 inside plot) */
  axisYOverride?: number;
}): { grid: SvgElement[]; axis: SvgElement[] } {
  const { scale, ticks, axis, plot, frame, theme, defs } = opts;
  const isTop = axis?.position === "top";
  const axisY = opts.axisYOverride ?? (isTop ? plot.y : plot.y + plot.h);
  const tickDir = axis?.tickDir ?? "in";
  const tickLen = tickDir === "none" ? 0 : tickDir === "cross" ? 4.5 : 3.5;
  const minorLen = tickDir === "none" ? 0 : tickDir === "cross" ? 3.8 : 2.2;
  const sign = (isTop ? 1 : -1) * (tickDir === "out" ? -1 : 1);

  const gridNodes: SvgElement[] = [];
  const axisNodes: SvgElement[] = [];

  for (const t of ticks) {
    const px = scale(t.value);
    if (!Number.isFinite(px) || px < plot.x - 1 || px > plot.x + plot.w + 1) continue;
    const cx = crisp(px);
    const onBorder = Math.abs(px - plot.x) < 1 || Math.abs(px - (plot.x + plot.w)) < 1;

    if (axis?.grid && !onBorder) {
      gridNodes.push(
        el("line", {
          x1: cx,
          y1: plot.y,
          x2: cx,
          y2: plot.y + plot.h,
          stroke: theme.grid,
          "stroke-width": theme.stroke.grid,
          "stroke-dasharray": theme.gridDash === "none" ? undefined : theme.gridDash,
        }),
      );
    }

    if (tickLen > 0) {
      axisNodes.push(
        el("line", {
          x1: cx,
          y1: tickDir === "cross" ? crisp(axisY) - tickLen : crisp(axisY),
          x2: cx,
          y2: tickDir === "cross" ? crisp(axisY) + tickLen : crisp(axisY) + sign * tickLen,
          stroke: theme.ink,
          "stroke-width": theme.stroke.tick,
        }),
      );
    }

    if (!axis?.hideLabels && !(axis?.hideZero && t.value === 0)) {
      axisNodes.push(
        richText(t.label, {
          x: px,
          y: isTop ? axisY - (tickDir === "out" ? tickLen + 8 : 11) : axisY + (tickDir === "out" ? tickLen + 10 : tickDir === "cross" ? 15 : 13),
          anchor: "middle",
          baseline: "central",
          size: theme.fontSize.tick,
          theme,
        }),
      );
    }
  }

  if (axis?.minorSubdivisions && axis.minorSubdivisions > 1 && minorLen > 0) {
    const minors = minorTicksBetween(
      ticks.map((t) => t.value),
      axis.minorSubdivisions,
    );
    for (const v of minors) {
      const px = scale(v);
      if (!Number.isFinite(px) || px < plot.x || px > plot.x + plot.w) continue;
      axisNodes.push(
        el("line", {
          x1: crisp(px),
          y1: tickDir === "cross" ? crisp(axisY) - minorLen : crisp(axisY),
          x2: crisp(px),
          y2: tickDir === "cross" ? crisp(axisY) + minorLen : crisp(axisY) + sign * minorLen,
          stroke: theme.inkMuted,
          "stroke-width": theme.stroke.tick * 0.85,
        }),
      );
    }
  }

  if (frame === "axes" && !isTop && axis?.arrow !== false) {
    const arrowId = registerArrowMarker(defs, theme);
    axisNodes.push(
      el("line", {
        x1: crisp(plot.x),
        y1: crisp(axisY),
        x2: crisp(plot.x + plot.w + 10),
        y2: crisp(axisY),
        stroke: theme.ink,
        "stroke-width": theme.stroke.axis,
        "marker-end": `url(#${arrowId})`,
      }),
    );
  }

  // Optional KICE double-wave axis break (≈) near left end of X-axis
  if (axis?.axisBreak && !isTop) {
    const bx = plot.x + 14;
    const ay = crisp(axisY);
    axisNodes.push(
      el("rect", { x: bx - 4, y: ay - 5, width: 8, height: 10, fill: theme.paper, stroke: "none" }),
      el("path", {
        d: `M ${bx - 1.8} ${ay - 5.5} Q ${bx - 4.8} ${ay - 2.5} ${bx - 1.8} ${ay} T ${bx - 1.8} ${ay + 5.5} M ${bx + 2} ${ay - 5.5} Q ${bx - 1} ${ay - 2.5} ${bx + 2} ${ay} T ${bx + 2} ${ay + 5.5}`,
        fill: "none",
        stroke: theme.ink,
        "stroke-width": 0.9,
      }),
    );
  }

  // Optional origin "0" label at bottom-left / zero-cross intersection
  if (axis?.showOrigin) {
    axisNodes.push(
      richText("0", {
        x: plot.x - 8,
        y: opts.axisYOverride !== undefined ? axisY : axisY + 12,
        anchor: "end",
        baseline: "central",
        size: theme.fontSize.tick,
        theme,
      }),
    );
  }

  // End-of-axis unit label placed flush beside the last tick (e.g. "250(천 ha)", "20(일)", "100(%)")
  if (axis?.unit) {
    const lastTick = ticks[ticks.length - 1];
    const lastTickX = lastTick ? scale(lastTick.value) : plot.x + plot.w;
    const lastTickW = lastTick && !axis.hideLabels ? measureText(lastTick.label, theme.fontSize.tick) : 0;
    const unitX = lastTickX + lastTickW / 2 + 0.5;
    axisNodes.push(
      richText(axis.unit, {
        x: unitX,
        y: isTop ? axisY - 11 : axisY + 13,
        anchor: "start",
        baseline: "central",
        size: theme.fontSize.unit,
        theme,
      }),
    );
  }

  // Axis label centered below bottom axis, above top axis, or inline at right tip for short open-axis symbols (e.g. *t*, *I*)
  if (axis?.label) {
    const isShortSymbol = frame === "axes" && measureText(axis.label, theme.fontSize.axisLabel) <= 36;
    const ly = isTop
      ? axisY - (axis.hideLabels ? 16 : 33)
      : opts.axisYOverride !== undefined || isShortSymbol
        ? axisY + (tickDir === "cross" ? 16 : 14)
        : axisY + (axis.hideLabels ? 18 : 35);
    axisNodes.push(
      richText(axis.label, {
        x: frame === "axes" ? plot.x + plot.w + 8 : plot.x + plot.w / 2,
        y: ly,
        anchor: frame === "axes" ? "end" : "middle",
        baseline: "central",
        size: theme.fontSize.axisLabel,
        voice: axis.labelVoice,
        theme,
      }),
    );
  }

  return { grid: gridNodes, axis: axisNodes };
}

export function renderCategoryXAxis(opts: {
  scale: BandScale;
  axis?: KiceAxisSpec;
  plot: PlotRect;
  frame: KiceFrameStyle;
  theme: KiceTheme;
  defs: DefsRegistry;
  separators?: boolean;
}): SvgElement[] {
  const { scale, axis, plot, frame, theme, defs, separators } = opts;
  const axisY = plot.y + plot.h;
  const out: SvgElement[] = [];

  if (frame === "axes" && axis?.arrow !== false) {
    const arrowId = registerArrowMarker(defs, theme);
    out.push(
      el("line", {
        x1: crisp(plot.x),
        y1: crisp(axisY),
        x2: crisp(plot.x + plot.w + 10),
        y2: crisp(axisY),
        stroke: theme.ink,
        "stroke-width": theme.stroke.axis,
        "marker-end": `url(#${arrowId})`,
      }),
    );
  } else if (frame === "axes") {
    // Plain horizontal axis line without arrowhead (e.g. 2027-CSAT-chem1-Q16)
    out.push(
      el("line", {
        x1: crisp(plot.x),
        y1: crisp(axisY),
        x2: crisp(plot.x + plot.w + 10),
        y2: crisp(axisY),
        stroke: theme.ink,
        "stroke-width": theme.stroke.axis,
      }),
    );
  }

  const tickDir = axis?.tickDir ?? (frame === "box" ? "in" : "none");
  const tickLen = tickDir === "none" ? 0 : 3.2;

  scale.domain.forEach((cat, i) => {
    const cx = scale.center(cat);
    if (cx === undefined) return;
    if (tickLen > 0) {
      out.push(
        el("line", {
          x1: crisp(cx),
          y1: crisp(axisY),
          x2: crisp(cx),
          y2: crisp(axisY) + (tickDir === "in" ? -tickLen : tickLen),
          stroke: theme.ink,
          "stroke-width": theme.stroke.tick,
        }),
      );
    }
    if (!axis?.hideLabels) {
      // Support side-by-side vertical Korean columns separated by \t (e.g. "라\n틴\t아\n메\n리\n카")
      if (cat.includes("\t")) {
        const cols = cat.split("\t");
        const colW = theme.fontSize.tick * 1.02;
        const x0 = cx - ((cols.length - 1) * colW) / 2;
        cols.forEach((col, ci) => {
          const lines = col.split("\n");
          lines.forEach((line, li) => {
            out.push(
              richText(line, {
                x: x0 + ci * colW,
                y: axisY + 12.5 + li * (theme.fontSize.tick * 1.08),
                anchor: "middle",
                baseline: "central",
                size: theme.fontSize.tick - 0.5,
                voice: axis?.labelVoice,
                theme,
              }),
            );
          });
        });
      } else {
        const lines = cat.split("\n");
        lines.forEach((line, li) => {
          out.push(
            richText(line, {
              x: cx,
              y: axisY + 13 + li * (theme.fontSize.tick * 1.12),
              anchor: "middle",
              baseline: "central",
              size: theme.fontSize.tick,
              voice: axis?.labelVoice,
              theme,
            }),
          );
        });
      }
    }
    if (separators && i < scale.domain.length - 1) {
      const sepX = (scale(cat) ?? 0) + scale.bandwidth + (scale.step - scale.bandwidth) / 2;
      out.push(
        el("line", {
          x1: crisp(sepX),
          y1: crisp(axisY - 4),
          x2: crisp(sepX),
          y2: crisp(axisY + 4),
          stroke: theme.inkMuted,
          "stroke-width": 0.65,
        }),
      );
    }
  });

  if (axis?.unit) {
    // Place unit flush beside the last category tick (e.g. "12(월)") so it never collides with a right Y-axis
    const lastCat = scale.domain[scale.domain.length - 1];
    const lastCx = lastCat ? (scale.center(lastCat) ?? plot.x + plot.w) : plot.x + plot.w;
    const lastW = lastCat ? measureText(lastCat.split("\n")[0], theme.fontSize.tick) : 0;
    out.push(
      richText(axis.unit, {
        x: lastCx + lastW / 2 + 0.5,
        y: axisY + 13,
        anchor: "start",
        baseline: "central",
        size: theme.fontSize.unit,
        theme,
      }),
    );
  }

  if (axis?.label) {
    out.push(
      richText(axis.label, {
        x: plot.x + plot.w / 2,
        y: axisY + 31,
        anchor: "middle",
        baseline: "central",
        size: theme.fontSize.axisLabel,
        theme,
      }),
    );
  }

  return out;
}

export function renderPlotBorder(plot: PlotRect, frame: KiceFrameStyle, theme: KiceTheme): SvgElement | null {
  if (frame !== "box") return null;
  return el("rect", {
    x: crisp(plot.x),
    y: crisp(plot.y),
    width: Math.round(plot.w),
    height: Math.round(plot.h),
    fill: "none",
    stroke: theme.ink,
    "stroke-width": theme.stroke.frame,
  });
}

export function renderUnitBox(text: string, x: number, y: number, theme: KiceTheme, anchor: "end" | "start" = "end"): SvgElement {
  const fs = theme.fontSize.dataLabel - 0.5;
  const w = Math.ceil(measureText(text, fs) + 12);
  const h = Math.ceil(fs + 9);
  const bx = anchor === "end" ? x - w : x;
  return el(
    "g",
    { class: "kc-unit-box" },
    el("rect", {
      x: crisp(bx),
      y: crisp(y),
      width: w,
      height: h,
      fill: theme.paper,
      stroke: theme.ink,
      "stroke-width": theme.stroke.legendBox,
    }),
    richText(text, {
      x: bx + w / 2,
      y: y + h / 2,
      anchor: "middle",
      baseline: "central",
      size: fs,
      voice: "gothic",
      theme,
    }),
  );
}

/** Wrap chart content in a complete standalone KICE SVG document with title, footnotes, source, and caption */
export function buildKiceDocument(opts: {
  width: number;
  height: number;
  spec: KiceBaseSpec;
  theme: KiceTheme;
  defs: DefsRegistry;
  body: SvgChild[];
  /** Optional raw inner mode for panel embedding (no outer <svg>, returns <g>) */
  embedded?: boolean;
}): SvgElement {
  const { width, height, spec, theme, defs, body, embedded } = opts;
  const pad = spec.padding ?? 8;
  const nodes: SvgChild[] = [];

  if (!embedded) {
    nodes.push(el("rect", { x: 0, y: 0, width, height, fill: theme.paper }));
  }

  // Title centered at top (e.g. 〈작물별 재배 면적〉)
  if (spec.title) {
    nodes.push(
      richText(spec.title, {
        x: width / 2,
        y: pad + theme.fontSize.title * 0.55,
        anchor: "middle",
        baseline: "central",
        size: theme.fontSize.title,
        voice: spec.titleVoice ?? "gothic",
        theme,
      }),
    );
  }

  nodes.push(...body);

  // Bottom chrome: caption, footnotes, leftNote, source
  let footY = height - pad;
  const hasFootnotes = (spec.footnotes?.length ?? 0) > 0;
  const hasBottomMeta = Boolean(spec.source || spec.leftNote);

  if (hasFootnotes) {
    const lines = spec.footnotes!;
    const lh = theme.fontSize.footnote + 4.5;
    for (let i = lines.length - 1; i >= 0; i--) {
      nodes.push(
        richText(lines[i], {
          x: pad,
          y: footY - theme.fontSize.footnote * 0.45,
          anchor: "start",
          baseline: "central",
          size: theme.fontSize.footnote,
          voice: spec.footnoteVoice ?? "gothic",
          theme,
        }),
      );
      if (i === lines.length - 1 && spec.source) {
        nodes.push(
          richText(spec.source, {
            x: width - pad,
            y: footY - theme.fontSize.footnote * 0.45,
            anchor: "end",
            baseline: "central",
            size: theme.fontSize.footnote,
            voice: "serif",
            theme,
          }),
        );
      }
      footY -= lh;
    }
  } else if (hasBottomMeta) {
    if (spec.leftNote) {
      nodes.push(
        richText(spec.leftNote, {
          x: pad,
          y: footY - theme.fontSize.footnote * 0.45,
          anchor: "start",
          baseline: "central",
          size: theme.fontSize.footnote,
          voice: "serif",
          theme,
        }),
      );
    }
    if (spec.source) {
      nodes.push(
        richText(spec.source, {
          x: width - pad,
          y: footY - theme.fontSize.footnote * 0.45,
          anchor: "end",
          baseline: "central",
          size: theme.fontSize.footnote,
          voice: "serif",
          theme,
        }),
      );
    }
    footY -= theme.fontSize.footnote + 6;
  }

  if (spec.caption) {
    nodes.push(
      richText(spec.caption, {
        x: width / 2,
        y: footY - theme.fontSize.caption * 0.5,
        anchor: "middle",
        baseline: "central",
        size: theme.fontSize.caption,
        voice: "serif",
        theme,
      }),
    );
  }

  if (embedded) {
    return el("g", { class: "kc-panel-item" }, nodes);
  }

  const defsEl = defs.toElement();
  return el(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width,
      height,
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-label": spec.title ?? spec.caption ?? "KICE chart",
    },
    defsEl,
    nodes,
  );
}

export function renderDocumentToString(doc: SvgElement): string {
  return serializeSvg(doc);
}
