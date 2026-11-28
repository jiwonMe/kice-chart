/**
 * KICE Print Coordinate Frame & Document Chrome:
 * - Outer SVG root with crisp paper background and <defs>
 * - Title (〈...〉), sub-figure caption ((가)), footnotes (* ...), leftNote, source ((기상청))
 * - Plot frame ("box" 4-sided closed rectangle vs "axes" L-shaped arrows)
 * - Left/Right Y axes, Bottom/Top X axes, inward/outward major & minor ticks, dashed gridlines
 * - Vertical stacked Korean axis labels & top/end unit tags
 */

import { minorTicksBetween, type BandScale, type LinearScale } from "./scale";
import { registerAxisArrowMarker, registerStartArrowMarker } from "./patterns";
import { resolveAxisTitle } from "./axisTitle";
import { extractTex, renderMath } from "./math";
import { crisp, DefsRegistry, el, n, serializeSvg, type SvgChild, type SvgElement } from "./svg";
import { formatKiceNumber, measureText, richText, verticalStackText, verticalStackWidth } from "./text";
import type { KiceTheme } from "./theme";
import type { KiceAxisSpec, KiceBaseSpec, KiceFrameSides, KiceFrameStyle, KiceTickSpec } from "../spec/types";

/** Resolve bordered frame styles ("box", "u", or custom sides object) into explicit booleans, or null for "axes"/"none". */
export function resolveFrameSides(frame: KiceFrameStyle): Required<KiceFrameSides> | null {
  if (frame === "box") return { top: true, right: true, bottom: true, left: true };
  if (frame === "u") return { top: false, right: true, bottom: true, left: true };
  if (typeof frame === "object" && frame !== null) {
    return { top: Boolean(frame.top), right: Boolean(frame.right), bottom: Boolean(frame.bottom), left: Boolean(frame.left) };
  }
  return null;
}

export interface ResolvedTick {
  value: number;
  label: string;
}

export function resolveTicks(scale: LinearScale, axis?: KiceAxisSpec, defaultCount = 5): ResolvedTick[] {
  if (axis?.ticks !== undefined) {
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

function measureTickWidth(label: string, theme: KiceTheme): number {
  const tex = extractTex(label);
  if (tex) {
    return renderMath(tex.tex, { fontSize: theme.fontSize.tick, color: theme.ink, display: tex.display, theme }).width;
  }
  return measureText(label, theme.fontSize.tick);
}

function renderTickLabel(
  label: string,
  x: number,
  y: number,
  anchor: "start" | "middle" | "end",
  theme: KiceTheme,
): SvgElement {
  const tex = extractTex(label);
  if (tex) {
    const m = renderMath(tex.tex, { fontSize: theme.fontSize.tick, color: theme.ink, display: tex.display, theme });
    const dx = anchor === "end" ? x - m.width : anchor === "middle" ? x - m.width / 2 : x;
    return el("g", { class: "kc-tick-math", transform: `translate(${n(dx)}, ${n(y - m.baseline)})` }, m.node);
  }
  return richText(label, { x, y, anchor, baseline: "central", size: theme.fontSize.tick, theme });
}

/** Measure margin needed for a vertical Y-axis (ticks + optional vertical-stacked label) */
export function measureYAxisMargin(ticks: readonly ResolvedTick[], axis: KiceAxisSpec | undefined, theme: KiceTheme): number {
  let maxTickW = 0;
  if (!axis?.hideLabels) {
    for (const t of ticks) {
      maxTickW = Math.max(maxTickW, measureTickWidth(t.label, theme));
    }
  }
  const title = resolveAxisTitle(axis, "left", theme);
  if (title) {
    const fontSize = axis?.labelLayout?.fontSize ?? theme.fontSize.axisLabel;
    const gap = axis?.labelLayout?.gap ?? fontSize * 0.28;
    const ticksWidth = maxTickW ? maxTickW + (axis?.tickDir === "out" ? 8.5 : 6) : 0;
    return Math.ceil(Math.max(18, title.width + gap + ticksWidth));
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
  /** Optional horizontal pixel extent `[x0, x1]` for gridlines (defaults to `[plot.x, plot.x + plot.w]`) */
  gridRange?: [number, number];
  /** Optional Y pixel of an internal zero X-axis (`crossZero`) so bottom-edge negative gridlines still draw */
  xAxisY?: number;
  /** Optional custom X pixel for an internal zero Y-axis (`yAxis.crossZero`) */
  axisXOverride?: number;
}): { grid: SvgElement[]; axis: SvgElement[] } {
  const { scale, ticks, axis, side, plot, frame, theme, defs } = opts;
  const isRight = side === "right";
  const axisX = opts.axisXOverride ?? (isRight ? plot.x + plot.w : plot.x);
  const gridX0 = opts.gridRange ? opts.gridRange[0] : plot.x;
  const gridX1 = opts.gridRange ? opts.gridRange[1] : plot.x + plot.w;
  const tickDir = axis?.tickDir ?? "in";
  const tickLen = tickDir === "none" ? 0 : tickDir === "cross" ? 4.2 : 3.5;
  const minorLen = tickDir === "none" ? 0 : tickDir === "cross" ? 3.2 : 2.2;
  const sign = (isRight ? -1 : 1) * (tickDir === "out" ? -1 : 1);

  const sides = resolveFrameSides(frame);
  const hasTopBorder = sides ? sides.top : false;
  const hasBottomBorder = sides ? sides.bottom : frame === "axes" && opts.xAxisY === undefined;

  const gridNodes: SvgElement[] = [];
  const axisNodes: SvgElement[] = [];

  // Major ticks & gridlines
  for (const t of ticks) {
    const py = scale(t.value);
    if (!Number.isFinite(py) || py < plot.y - 1 || py > plot.y + plot.h + 1) continue;
    const cy = crisp(py);
    const onBorder =
      (hasTopBorder && Math.abs(py - plot.y) < 1) ||
      (hasBottomBorder && Math.abs(py - (plot.y + plot.h)) < 1) ||
      (opts.xAxisY !== undefined && Math.abs(py - opts.xAxisY) < 1);

    if (axis?.grid && !onBorder) {
      gridNodes.push(
        el("line", {
          x1: gridX0,
          y1: cy,
          x2: gridX1,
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
          x1: tickDir === "cross" ? crisp(axisX) - tickLen : crisp(axisX),
          y1: cy,
          x2: tickDir === "cross" ? crisp(axisX) + tickLen : crisp(axisX) + sign * tickLen,
          y2: cy,
          stroke: theme.ink,
          "stroke-width": theme.stroke.tick,
        }),
      );
    }

    if (!axis?.hideLabels && !(axis?.hideZero && t.value === 0)) {
      axisNodes.push(
        renderTickLabel(
          t.label,
          isRight ? axisX + (tickDir === "out" ? tickLen + 5 : 6) : axisX - (tickDir === "out" ? tickLen + 5 : 6),
          py,
          isRight ? "start" : "end",
          theme,
        ),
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
            x1: gridX0,
            y1: crisp(py),
            x2: gridX1,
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

  // Axis arrow for open "axes" frame (flips downward when yAxis.reverse is true, e.g. depth profiles)
  const hasArrow = frame === "axes" && !isRight && axis?.arrow !== false;
  const isReversedY = Boolean(axis?.reverse);
  const axisTop = hasArrow && !isReversedY ? plot.y - 10 : plot.y;
  const axisBottom = hasArrow && isReversedY ? plot.y + plot.h + 10 : plot.y + plot.h;
  if (hasArrow) {
    const arrowId = registerAxisArrowMarker(defs, theme);
    const startArrowId = axis?.arrowStart ? registerStartArrowMarker(defs, theme, "axis-arrow-start", theme.axisArrowScale ?? 2) : null;
    axisNodes.push(
      el("line", {
        x1: crisp(axisX),
        y1: crisp(isReversedY ? plot.y - (axis?.arrowStart ? 10 : 0) : plot.y + plot.h + (axis?.arrowStart ? 10 : 0)),
        x2: crisp(axisX),
        y2: crisp(isReversedY ? axisBottom : axisTop),
        stroke: theme.ink,
        "stroke-width": theme.stroke.axis,
        "marker-start": startArrowId ? `url(#${startArrowId})` : undefined,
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

  const title = resolveAxisTitle(axis, side, theme);
  if (title && axis) {
    const layout = axis.labelLayout;
    const fontSize = layout?.fontSize ?? theme.fontSize.axisLabel;
    const align = layout?.align ?? (layout ? "top" : "center");
    // With an arrowhead, start beside the arrow tip; without an arrowhead, align the first line level with the top tick.
    const anchorTop = layout?.anchorTo === "plot" ? plot.y : hasArrow ? axisTop : plot.y - fontSize / 2;
    const [dx, dy] = layout?.offset ?? [0, 0];
    const top =
      (align === "center"
        ? plot.y + (plot.h - title.height) / 2
        : align === "bottom"
          ? plot.y + plot.h - title.height
          : anchorTop) + dy;
    // Only ticks vertically overlapping a title box displace it, so a lone origin
    // does not push a short upper title away from the axis arrow.
    const gap = layout?.gap ?? fontSize * 0.28;
    let offset = title.width / 2 + gap;
    if (!axis.hideLabels) {
      for (const tick of ticks) {
        const y = scale(tick.value);
        if ((axis.hideZero && tick.value === 0) || y < plot.y - 1 || y > plot.y + plot.h + 1) continue;
        for (const box of title.boxes) {
          if (y + theme.fontSize.tick / 2 < top + box.y || y - theme.fontSize.tick / 2 > top + box.y + box.h) continue;
          const nearEdge = isRight ? -box.x : box.x + box.w;
          const tickWidth = measureTickWidth(tick.label, theme) + (tickDir === "out" ? tickLen + 5 : 6);
          offset = Math.max(offset, nearEdge + gap + tickWidth);
        }
      }
    }
    axisNodes.push(title.render(axisX + (isRight ? offset : -offset) + dx, top));
    return { grid: gridNodes, axis: axisNodes };
  }

  // Top-of-axis unit label (e.g. "(℃)", "(mm)", "(%)", "(단위: 달러)")
  // Prevent wide left-side units from clipping past x = 0 by clamping to left-aligned start.
  if (axis?.unit) {
    const unitW = measureText(axis.unit, theme.fontSize.unit);
    const clipsLeft = !isRight && axisX - 2 - unitW < 2;
    axisNodes.push(
      richText(axis.unit, {
        x: isRight ? axisX + 2 : clipsLeft ? 4 : axisX - 2,
        y: plot.y - Math.max(15, theme.fontSize.unit * 0.95),
        anchor: isRight || clipsLeft ? "start" : "end",
        baseline: "central",
        size: theme.fontSize.unit,
        voice: axis.labelVoice,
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
  /** Optional custom origin X pixel (used when yAxis.crossZero places Y-axis at x=0 inside plot) */
  originX?: number;
  /** Optional vertical pixel extent `[y0, y1]` for gridlines (defaults to `[plot.y, plot.y + plot.h]`) */
  gridRange?: [number, number];
}): { grid: SvgElement[]; axis: SvgElement[] } {
  const { scale, ticks, axis, plot, frame, theme, defs } = opts;
  const isTop = axis?.position === "top";
  const axisY = opts.axisYOverride ?? (isTop ? plot.y : plot.y + plot.h);
  const gridY0 = opts.gridRange ? opts.gridRange[0] : plot.y;
  const gridY1 = opts.gridRange ? opts.gridRange[1] : plot.y + plot.h;
  const tickDir = axis?.tickDir ?? "in";
  const tickLen = tickDir === "none" ? 0 : tickDir === "cross" ? 4.5 : 3.5;
  const minorLen = tickDir === "none" ? 0 : tickDir === "cross" ? 3.8 : 2.2;
  const sign = (isTop ? 1 : -1) * (tickDir === "out" ? -1 : 1);

  const sides = resolveFrameSides(frame);
  const hasLeftBorder = sides ? sides.left : frame === "axes";
  const hasRightBorder = sides ? sides.right : false;

  const gridNodes: SvgElement[] = [];
  const axisNodes: SvgElement[] = [];

  for (const t of ticks) {
    const px = scale(t.value);
    if (!Number.isFinite(px) || px < plot.x - 1 || px > plot.x + plot.w + 1) continue;
    const cx = crisp(px);
    const onBorder = (hasLeftBorder && Math.abs(px - plot.x) < 1) || (hasRightBorder && Math.abs(px - (plot.x + plot.w)) < 1);

    if (axis?.grid && !onBorder) {
      gridNodes.push(
        el("line", {
          x1: cx,
          y1: gridY0,
          x2: cx,
          y2: gridY1,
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

    const tickOffsetDown = Math.max(tickDir === "out" ? tickLen + 10 : tickDir === "cross" ? 15 : 13, theme.fontSize.tick * (tickDir === "cross" ? 0.8 : 0.72));
    const tickOffsetUp = Math.max(tickDir === "out" ? tickLen + 8 : 11, theme.fontSize.tick * 0.68);
    if (!axis?.hideLabels && !(axis?.hideZero && t.value === 0)) {
      axisNodes.push(
        renderTickLabel(
          t.label,
          px,
          isTop ? axisY - tickOffsetUp : axisY + tickOffsetDown,
          "middle",
          theme,
        ),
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

  if (frame === "axes" && axis?.arrow !== false) {
    const arrowId = registerAxisArrowMarker(defs, theme);
    const startArrowId = axis?.arrowStart ? registerStartArrowMarker(defs, theme, "axis-arrow-start", theme.axisArrowScale ?? 2) : null;
    axisNodes.push(
      el("line", {
        x1: crisp(plot.x - (axis?.arrowStart ? 10 : 0)),
        y1: crisp(axisY),
        x2: crisp(plot.x + plot.w + 10),
        y2: crisp(axisY),
        stroke: theme.ink,
        "stroke-width": theme.stroke.axis,
        "marker-start": startArrowId ? `url(#${startArrowId})` : undefined,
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

  const originOffset = Math.max(12, theme.fontSize.tick * 0.68);
  const xTickDown = Math.max(tickDir === "out" ? tickLen + 10 : tickDir === "cross" ? 15 : 13, theme.fontSize.tick * (tickDir === "cross" ? 0.8 : 0.72));
  const xTickUp = Math.max(tickDir === "out" ? tickLen + 8 : 11, theme.fontSize.tick * 0.68);
  const xTitleDown = Math.max(35, xTickDown + theme.fontSize.tick * 0.55 + theme.fontSize.axisLabel * 0.65);
  const xTitleUp = Math.max(33, xTickUp + theme.fontSize.tick * 0.55 + theme.fontSize.axisLabel * 0.65);

  // Optional origin "0" label at bottom-left / zero-cross intersection
  if (axis?.showOrigin) {
    const ox = opts.originX ?? plot.x;
    axisNodes.push(
      richText("0", {
        x: ox - 8,
        y: opts.axisYOverride !== undefined ? (opts.originX !== undefined ? axisY + originOffset : axisY) : axisY + originOffset,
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
        y: isTop ? axisY - Math.max(11, theme.fontSize.tick * 0.68) : axisY + xTickDown,
        anchor: "start",
        baseline: "central",
        size: theme.fontSize.unit,
        theme,
      }),
    );
  }

  // Axis label centered below bottom axis, above top axis, or inline at right tip for short open-axis symbols (e.g. *t*, *I*)
  const xTitle = resolveAxisTitle(axis ? { ...axis, unit: undefined } : undefined, isTop ? "top" : "bottom", theme);
  if (xTitle && axis) {
    const [dx, dy] = axis.labelLayout?.offset ?? [0, 0];
    const ly = isTop
      ? axisY - (axis.hideLabels ? 16 : xTitleUp) - xTitle.height / 2
      : axisY + (axis.hideLabels ? Math.max(18, theme.fontSize.axisLabel * 0.9) : xTitleDown) - xTitle.height / 2;
    axisNodes.push(xTitle.render(plot.x + plot.w / 2 + dx, ly + dy));
  } else if (axis?.label) {
    const isShortSymbol = frame === "axes" && measureText(axis.label, theme.fontSize.axisLabel) <= Math.max(36, theme.fontSize.axisLabel * 2.25);
    const hasVisibleTicks = !axis.hideLabels && ticks.some((t) => Boolean(t.label));
    const ly = isTop
      ? axisY - (axis.hideLabels ? 16 : xTitleUp)
      : opts.axisYOverride !== undefined || isShortSymbol || !hasVisibleTicks
        ? axisY + Math.max(tickDir === "cross" ? 16 : 14, theme.fontSize.axisLabel * 0.78)
        : axisY + xTitleDown;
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
  /** Optional display text per category, independent of the scale key. */
  labels?: readonly string[];
  labelOffset?: number;
}): SvgElement[] {
  const { scale, axis, plot, frame, theme, defs, separators } = opts;
  const axisY = plot.y + plot.h;
  const out: SvgElement[] = [];

  if (frame === "axes" && axis?.arrow !== false) {
    const arrowId = registerAxisArrowMarker(defs, theme);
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

  const tickDir = axis?.tickDir ?? (resolveFrameSides(frame) ? "in" : "none");
  const tickLen = tickDir === "none" ? 0 : 3.2;

  const labelY = axisY + (opts.labelOffset ?? 0);
  scale.domain.forEach((key, i) => {
    const cat = opts.labels?.[i] ?? key;
    const cx = scale.center(key);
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
                y: labelY + 12.5 + li * (theme.fontSize.tick * 1.08),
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
        const isSingleCharStack = lines.length > 1 && lines.every((l) => [...l.trim()].length <= 1);
        const lineStep = theme.fontSize.tick * (isSingleCharStack ? 1.03 : 1.12);
        lines.forEach((line, li) => {
          out.push(
            richText(line, {
              x: cx,
              y: labelY + 13 + li * lineStep,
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
      const sepX = (cx + (scale.center(scale.domain[i + 1]) ?? cx)) / 2;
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
    const lastLabel = opts.labels?.[scale.domain.length - 1] ?? lastCat;
    const lastW = lastLabel ? measureText(lastLabel.split("\n")[0], theme.fontSize.tick) : 0;
    out.push(
      richText(axis.unit, {
        x: lastCx + lastW / 2 + 0.5,
        y: labelY + 13,
        anchor: "start",
        baseline: "central",
        size: theme.fontSize.unit,
        theme,
      }),
    );
  }

  const catTitle = resolveAxisTitle(axis ? { ...axis, unit: undefined } : undefined, "bottom", theme);
  if (catTitle && axis) {
    const [dx, dy] = axis.labelLayout?.offset ?? [0, 0];
    out.push(catTitle.render(plot.x + plot.w / 2 + dx, axisY + 31 - catTitle.height / 2 + dy));
  } else if (axis?.label) {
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
  const sides = resolveFrameSides(frame);
  if (!sides) return null;
  const x0 = crisp(plot.x);
  const y0 = crisp(plot.y);
  const w = Math.round(plot.w);
  const h = Math.round(plot.h);
  const x1 = x0 + w;
  const y1 = y0 + h;

  if (sides.top && sides.right && sides.bottom && sides.left) {
    return el("rect", {
      x: x0,
      y: y0,
      width: w,
      height: h,
      fill: "none",
      stroke: theme.ink,
      "stroke-width": theme.stroke.frame,
    });
  }

  // Emit connected path for U-shaped / L-shaped / custom side combinations so corners stay crisp
  const segs: string[] = [];
  if (!sides.top && sides.left && sides.bottom && sides.right) {
    segs.push(`M ${x0} ${y0} V ${y1} H ${x1} V ${y0}`);
  } else {
    if (sides.top) segs.push(`M ${x0} ${y0} H ${x1}`);
    if (sides.right) segs.push(`M ${x1} ${y0} V ${y1}`);
    if (sides.bottom) segs.push(`M ${x0} ${y1} H ${x1}`);
    if (sides.left) segs.push(`M ${x0} ${y0} V ${y1}`);
  }
  if (segs.length === 0) return null;
  return el("path", {
    class: "kc-plot-border",
    d: segs.join(" "),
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

/** Build KICE document chrome (paper background, top title, and bottom caption/footnotes/source) without wrapping in <svg>. */
export function buildKiceChromeNodes(opts: {
  width: number;
  height: number;
  spec: KiceBaseSpec;
  theme: KiceTheme;
  titleCenterX?: number;
  embedded?: boolean;
}): { header: SvgChild[]; footer: SvgChild[] } {
  const { width, height, spec, theme, titleCenterX, embedded } = opts;
  const pad = spec.padding ?? 8;
  const header: SvgChild[] = [];
  const footer: SvgChild[] = [];

  if (!embedded) {
    header.push(el("rect", { x: 0, y: 0, width, height, fill: theme.paper }));
  }

  // Title centered at top: 〈...〉 / region headings use gothic; parenthesized panel labels (가)/(나)/(다) default to serif
  if (spec.title) {
    const isPanelTag = /^\([가-힣A-Za-z0-9]+\)$/.test(spec.title.trim());
    header.push(
      richText(spec.title, {
        x: titleCenterX ?? width / 2,
        y: pad + theme.fontSize.title * 0.55,
        anchor: "middle",
        baseline: "central",
        size: theme.fontSize.title,
        voice: spec.titleVoice ?? (isPanelTag ? "serif" : "gothic"),
        theme,
      }),
    );
  }

  // Bottom chrome: caption, footnotes, leftNote, source
  let footY = height - pad;
  const hasFootnotes = (spec.footnotes?.length ?? 0) > 0;
  const hasBottomMeta = Boolean(spec.source || spec.leftNote);

  if (hasFootnotes) {
    const lines = spec.footnotes!;
    const lh = theme.fontSize.footnote + 4.5;
    for (let i = lines.length - 1; i >= 0; i--) {
      footer.push(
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
        footer.push(
          richText(spec.source, {
            x: width - pad,
            y: footY - theme.fontSize.footnote * 0.45,
            anchor: "end",
            baseline: "central",
            size: theme.fontSize.footnote,
            voice: spec.sourceVoice ?? theme.defaultVoice,
            theme,
          }),
        );
      }
      footY -= lh;
    }
  } else if (hasBottomMeta) {
    if (spec.leftNote) {
      footer.push(
        richText(spec.leftNote, {
          x: pad,
          y: footY - theme.fontSize.footnote * 0.45,
          anchor: "start",
          baseline: "central",
          size: theme.fontSize.footnote,
          voice: theme.defaultVoice,
          theme,
        }),
      );
    }
    if (spec.source) {
      footer.push(
        richText(spec.source, {
          x: width - pad,
          y: footY - theme.fontSize.footnote * 0.45,
          anchor: "end",
          baseline: "central",
          size: theme.fontSize.footnote,
          voice: spec.sourceVoice ?? theme.defaultVoice,
          theme,
        }),
      );
    }
    footY -= theme.fontSize.footnote + 6;
  }

  if (spec.caption) {
    footer.push(
      richText(spec.caption, {
        x: width / 2,
        y: footY - theme.fontSize.caption * 0.5,
        anchor: "middle",
        baseline: "central",
        size: theme.fontSize.caption,
        voice: spec.captionVoice ?? "serif",
        theme,
      }),
    );
  }

  return { header, footer };
}

/** Wrap chart content in a complete standalone KICE SVG document with title, footnotes, source, and caption */
export function buildKiceDocument(opts: {
  width: number;
  height: number;
  spec: KiceBaseSpec;
  theme: KiceTheme;
  defs: DefsRegistry;
  body: SvgChild[];
  /** Optional horizontal center for top title (defaults to `width / 2`; pass plot center for asymmetric layouts) */
  titleCenterX?: number;
  /** Optional raw inner mode for panel embedding (no outer <svg>, returns <g>) */
  embedded?: boolean;
}): SvgElement {
  const { width, height, spec, theme, defs, body, titleCenterX, embedded } = opts;
  const { header, footer } = buildKiceChromeNodes({ width, height, spec, theme, titleCenterX, embedded });
  const nodes: SvgChild[] = [...header, ...body, ...footer];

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
