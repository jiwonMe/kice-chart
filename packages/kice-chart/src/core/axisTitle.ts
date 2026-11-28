/**
 * Composable, customizable axis title layout engine.
 *
 * Handles:
 * - Upright multi-column vertical stacks (with optional vertical parenthesis arcs for `(...)`)
 * - Horizontal multi-line titles with optional centered units below
 * - TeX/LaTeX math expressions (`$...$` or `labelLayout.math`) delegated to `renderMath`
 *   (MathJax, KaTeX, custom renderer, or zero-dep built-in fallback)
 * - Full user override via `axis.labelLayout.render` or `theme.axisTitleRenderer`
 */

import type { KiceAxisSpec, KiceAxisTitleBox, KiceAxisTitleRenderContext } from "../spec/types";
import { extractTex, renderMath } from "./math";
import { el, n, type SvgElement } from "./svg";
import { measureText, richText } from "./text";
import type { KiceFontVoice, KiceTheme } from "./theme";

export interface VerticalColumnMetrics {
  rows: { text: string; cy: number }[];
  arcs: { top: number; bottom: number; cap: number }[];
  width: number;
  height: number;
}

export interface VerticalColumnOptions {
  size: number;
  lineHeight?: number;
  wordGap?: number;
  parenStyle?: "arc" | "inline";
}

/**
 * Lay out a single upright vertical text column.
 * - Spaces separate words with a subtle vertical word gap.
 * - Parenthesized runs `(...)` draw vertical Bézier caps by default (`parenStyle: "arc"`),
 *   or stay as a single horizontal row when `parenStyle: "inline"`.
 */
export function layoutVerticalColumn(label: string, opts: VerticalColumnOptions): VerticalColumnMetrics {
  const { size } = opts;
  const rowAdvance = opts.lineHeight ?? size;
  const wordGap = opts.wordGap ?? size * 0.38;
  const parenStyle = opts.parenStyle ?? "arc";

  const rows: { text: string; cy: number }[] = [];
  const arcs: { top: number; bottom: number; cap: number }[] = [];
  let height = 0;
  let maxWidth = size;

  const pushWords = (chunk: string, leadingGap: boolean) => {
    const words = chunk.trim().split(/\s+/u).filter(Boolean);
    for (let wi = 0; wi < words.length; wi++) {
      if (rows.length > 0 && (wi > 0 || leadingGap)) {
        height += wordGap;
      }
      for (const ch of words[wi]) {
        rows.push({ text: ch, cy: height + rowAdvance / 2 });
        height += rowAdvance;
      }
    }
  };

  // Split into parenthesized segments `(...)` vs plain text runs
  const segRe = /\([^)]+\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = segRe.exec(label)) !== null) {
    if (m.index > last) {
      const before = label.slice(last, m.index);
      pushWords(before, rows.length > 0 && /^\s/.test(before));
    }
    const seg = m[0];
    const hasSpaceBefore = m.index > last && /\s$/.test(label.slice(last, m.index));
    if (parenStyle === "inline") {
      if (rows.length > 0 && hasSpaceBefore) height += wordGap;
      rows.push({ text: seg, cy: height + rowAdvance / 2 });
      height += rowAdvance;
      maxWidth = Math.max(maxWidth, measureText(seg, size));
    } else {
      const inner = seg.slice(1, -1).trim();
      if (inner.length > 0) {
        const cap = size * 0.26;
        const arcTop = height;
        height += cap;
        pushWords(inner, false);
        height += cap;
        arcs.push({ top: arcTop, bottom: height, cap });
      }
    }
    last = m.index + seg.length;
  }
  if (last < label.length) {
    const tail = label.slice(last);
    pushWords(tail, rows.length > 0 && /^\s/.test(tail));
  }

  return { rows, arcs, width: maxWidth, height };
}

interface MeasuredLine {
  width: number;
  height: number;
  draw: (cx: number, top: number) => SvgElement;
}

function measureInlineItem(text: string, size: number, voice: KiceFontVoice | undefined, theme: KiceTheme): MeasuredLine {
  const tex = extractTex(text);
  if (tex) {
    const rendered = renderMath(tex.tex, {
      fontSize: size,
      color: theme.ink,
      display: true,
      voice,
      theme,
    });
    return {
      width: rendered.width,
      height: rendered.height,
      draw: (cx, top) =>
        el("g", { transform: `translate(${n(cx - rendered.width / 2)}, ${n(top)})` }, rendered.node),
    };
  }

  const w = measureText(text, size);
  return {
    width: w,
    height: size,
    draw: (cx, top) =>
      richText(text, {
        x: cx,
        y: top + size / 2,
        anchor: "middle",
        baseline: "central",
        size,
        voice,
        theme,
      }),
  };
}

/** Whether this axis opts into the composable axis-title layout / custom renderer / TeX math. */
export function hasCustomAxisTitle(axis: KiceAxisSpec | undefined, theme: KiceTheme): boolean {
  if (!axis) return false;
  if (axis.labelLayout || theme.axisTitleRenderer) return true;
  if (axis.label && extractTex(axis.label)) return true;
  return false;
}

/**
 * Resolve measurement boxes and render closure for an axis title.
 * Checks custom `axis.labelLayout.render` / `theme.axisTitleRenderer` first,
 * then builds the declarative vertical, horizontal, or TeX math layout.
 */
export function resolveAxisTitle(
  axis: KiceAxisSpec | undefined,
  side: "left" | "right" | "bottom" | "top",
  theme: KiceTheme,
): KiceAxisTitleBox | null {
  if (!axis) return null;
  const layout = axis.labelLayout;
  const fontSize = layout?.fontSize ?? theme.fontSize.axisLabel;
  const unitFontSize = theme.fontSize.unit;
  const voice = axis.labelVoice;

  const ctx: KiceAxisTitleRenderContext = { axis, side, fontSize, unitFontSize, voice, theme };
  const customHook = layout?.render ?? theme.axisTitleRenderer;
  if (customHook) {
    const custom = customHook(ctx);
    if (custom) return custom;
  }

  if (!layout && !(axis.label && extractTex(axis.label))) return null;

  const draws: ((cx: number, top: number) => SvgElement[])[] = [];
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  let width = 0;
  let height = 0;

  const explicitTex = layout?.math;
  const labelTex = !explicitTex && axis.label ? extractTex(axis.label) : null;
  const orientation =
    layout?.orientation ??
    (explicitTex || labelTex
      ? "horizontal"
      : layout?.columns?.length
        ? "vertical"
        : axis.verticalStack === false
          ? "horizontal"
          : "vertical");

  if (explicitTex) {
    const rendered = renderMath(explicitTex, {
      fontSize,
      color: theme.ink,
      display: true,
      voice,
      theme,
    });
    width = rendered.width;
    height = rendered.height;
    boxes.push({ x: -width / 2, y: 0, w: width, h: height });
    draws.push((cx, top) => [
      el("g", { transform: `translate(${n(cx - width / 2)}, ${n(top)})` }, rendered.node),
    ]);
  } else if (orientation === "vertical") {
    const rawCols = layout?.columns ?? (axis.label ? axis.label.split("\t") : []);
    const cols = rawCols
      .map((text) =>
        layoutVerticalColumn(text, {
          size: fontSize,
          lineHeight: layout?.lineHeight,
          wordGap: layout?.wordGap,
          parenStyle: layout?.parenStyle,
        }),
      )
      .filter((col) => col.rows.length > 0);

    if (cols.length > 0) {
      const colGap = layout?.columnGap ?? fontSize * 1.2;
      // Place column centers left-to-right, respecting wider inline columns when present
      const centers: number[] = [0];
      for (let i = 1; i < cols.length; i++) {
        const minStep = (cols[i - 1].width + cols[i].width) / 2 + fontSize * 0.2;
        centers.push(centers[i - 1] + Math.max(colGap, minStep));
      }
      const leftEdge = centers[0] - cols[0].width / 2;
      const rightEdge = centers[cols.length - 1] + cols[cols.length - 1].width / 2;
      const mid = (leftEdge + rightEdge) / 2;
      width = rightEdge - leftEdge;
      height = Math.max(...cols.map((c) => c.height));

      cols.forEach((col, i) => {
        const relX = centers[i] - mid;
        boxes.push({ x: relX - col.width / 2, y: 0, w: col.width, h: col.height });
      });

      draws.push((cx, top) => {
        const out: SvgElement[] = [];
        cols.forEach((col, i) => {
          const x = cx + (centers[i] - mid);
          for (const row of col.rows) {
            out.push(
              richText(row.text, {
                x,
                y: top + row.cy,
                anchor: "middle",
                baseline: "central",
                size: fontSize,
                voice,
                theme,
              }),
            );
          }
          const r = fontSize * 0.46;
          for (const arc of col.arcs) {
            out.push(
              el("path", {
                d:
                  `M ${n(x - r)} ${n(top + arc.top + arc.cap)} Q ${n(x)} ${n(top + arc.top - arc.cap / 2)} ${n(x + r)} ${n(top + arc.top + arc.cap)} ` +
                  `M ${n(x - r)} ${n(top + arc.bottom - arc.cap)} Q ${n(x)} ${n(top + arc.bottom + arc.cap / 2)} ${n(x + r)} ${n(top + arc.bottom - arc.cap)}`,
                fill: "none",
                stroke: theme.ink,
                "stroke-width": Math.max(0.85, fontSize * 0.048),
                "stroke-linecap": "round",
              }),
            );
          }
        });
        return out;
      });
    }
  } else if (axis.label) {
    const rawLines = labelTex ? [axis.label] : axis.label.split("\n");
    const items = rawLines.map((line) => measureInlineItem(line, fontSize, voice, theme));
    const lineGap = Math.max(0, (layout?.lineHeight ?? fontSize * 1.15) - fontSize);
    const placements: { item: MeasuredLine; y: number }[] = [];
    let curY = 0;
    for (const item of items) {
      if (placements.length > 0) curY += lineGap;
      placements.push({ item, y: curY });
      boxes.push({ x: -item.width / 2, y: curY, w: item.width, h: item.height });
      width = Math.max(width, item.width);
      curY += item.height;
    }
    height = curY;
    draws.push((cx, top) => placements.map(({ item, y }) => item.draw(cx, top + y)));
  }

  if (axis.unit) {
    const unitItem = measureInlineItem(axis.unit, unitFontSize, voice, theme);
    const unitGap = layout?.unitGap ?? fontSize * 0.15;
    const unitTop = height > 0 ? height + unitGap : 0;
    boxes.push({ x: -unitItem.width / 2, y: unitTop, w: unitItem.width, h: unitItem.height });
    width = Math.max(width, unitItem.width);
    height = unitTop + unitItem.height;
    draws.push((cx, top) => [unitItem.draw(cx, top + unitTop)]);
  }

  if (!draws.length) return null;
  const cls = explicitTex || labelTex ? "kc-axis-title-math" : `kc-axis-title-${orientation}`;
  return {
    width,
    height,
    boxes,
    render: (cx, top) => el("g", { class: cls }, draws.flatMap((draw) => draw(cx, top))),
  };
}
