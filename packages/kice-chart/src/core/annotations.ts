/**
 * KICE Exam Annotations:
 * - Drop-lines (수선 점선) from (x, y) to axes with optional symbolic tick labels
 * - Horizontal / vertical reference lines
 * - Shaded coordinate range bands
 * - Direct callout labels with optional straight leader lines
 */

import { resolveFill, lineDashArray, registerArrowMarker, registerStartArrowMarker } from "./patterns";
import { crisp, el, type DefsRegistry, type SvgElement } from "./svg";
import { renderCircledJamo, richText } from "./text";
import type { KiceTheme } from "./theme";
import type { KiceAnnotation } from "../spec/types";

export interface AnnotationContext {
  plotX: number;
  plotY: number;
  plotW: number;
  plotH: number;
  /** Pixel Y of the X-axis (equals `yScale(0)` when `crossZero` is true, otherwise `plotY + plotH`) */
  xAxisY?: number;
  /** Pixel X of the Y-axis (equals `xScale(0)` when `yAxis.crossZero` is true, otherwise `plotX`) */
  yAxisX?: number;
  xToPx: (x: number | string) => number | undefined;
  yToPx: (y: number, axis?: "y" | "y2") => number | undefined;
  theme: KiceTheme;
  defs: DefsRegistry;
}

export function renderAnnotationsUnder(annotations: readonly KiceAnnotation[] | undefined, ctx: AnnotationContext): SvgElement[] {
  if (!annotations?.length) return [];
  const out: SvgElement[] = [];
  const { plotX, plotY, plotW, plotH, xToPx, yToPx, theme, defs } = ctx;

  for (const ann of annotations) {
    if (ann.kind === "xband") {
      const a = xToPx(ann.from);
      const b = xToPx(ann.to);
      if (a === undefined || b === undefined) continue;
      const x0 = Math.min(a, b);
      const w = Math.abs(b - a);
      out.push(
        el("rect", {
          x: x0,
          y: plotY,
          width: w,
          height: plotH,
          fill: resolveFill(ann.fill ?? "solid-light", defs, theme),
          opacity: ann.opacity ?? 0.55,
        }),
      );
      if (ann.label) {
        out.push(
          richText(ann.label, {
            x: x0 + w / 2,
            y: plotY + 12,
            anchor: "middle",
            size: theme.fontSize.dataLabel - 1,
            theme,
          }),
        );
      }
    } else if (ann.kind === "yband") {
      const a = yToPx(ann.from);
      const b = yToPx(ann.to);
      if (a === undefined || b === undefined) continue;
      const y0 = Math.min(a, b);
      const h = Math.abs(b - a);
      out.push(
        el("rect", {
          x: plotX,
          y: y0,
          width: plotW,
          height: h,
          fill: resolveFill(ann.fill ?? "solid-light", defs, theme),
          opacity: ann.opacity ?? 0.55,
        }),
      );
      if (ann.label) {
        out.push(
          richText(ann.label, {
            x: plotX + plotW - 6,
            y: y0 + h / 2,
            anchor: "end",
            size: theme.fontSize.dataLabel - 1,
            theme,
          }),
        );
      }
    } else if (ann.kind === "dropline") {
      // Draw drop-line dashed guidelines UNDER data marks so bar outlines & curves remain crisp
      const px = xToPx(ann.x);
      const py = yToPx(ann.y, ann.axis);
      if (px === undefined || py === undefined) continue;
      const cx = crisp(px);
      const cy = crisp(py);
      const toX = ann.toX !== false;
      const toY = ann.toY !== false;
      const yAxisX = ann.axis === "y2" ? plotX + plotW : (ctx.yAxisX ?? plotX);
      if (toY) {
        out.push(
          el("line", {
            x1: yAxisX,
            y1: cy,
            x2: cx,
            y2: cy,
            stroke: theme.ink,
            "stroke-width": theme.stroke.dropLine,
            "stroke-dasharray": theme.gridDash,
          }),
        );
      }
      if (toX) {
        const xAxisTarget = crisp(ctx.xAxisY ?? plotY + plotH);
        out.push(
          el("line", {
            x1: cx,
            y1: cy,
            x2: cx,
            y2: xAxisTarget,
            stroke: theme.ink,
            "stroke-width": theme.stroke.dropLine,
            "stroke-dasharray": theme.gridDash,
          }),
        );
      }
    } else if (ann.kind === "span" && ann.guides) {
      if (ann.orientation === "vertical") {
        const a = yToPx(Number(ann.from));
        const b = yToPx(Number(ann.to));
        if (a === undefined || b === undefined) continue;
        const spanX =
          ann.x !== undefined
            ? (xToPx(ann.x) ?? plotX + plotW) + (ann.offset ?? 0)
            : ann.position === "left"
              ? plotX + (ann.offset ?? -14)
              : plotX + plotW + (ann.offset ?? 14);
        const targetX = ann.guideToX !== undefined ? (xToPx(ann.guideToX) ?? (ctx.yAxisX ?? plotX)) : (ctx.yAxisX ?? plotX);
        for (const gy of [a, b]) {
          out.push(
            el("line", {
              x1: crisp(targetX),
              y1: crisp(gy),
              x2: crisp(spanX),
              y2: crisp(gy),
              stroke: theme.ink,
              "stroke-width": theme.stroke.dropLine,
              "stroke-dasharray": theme.gridDash,
            }),
          );
        }
        continue;
      }
      const a = xToPx(ann.from);
      const b = xToPx(ann.to);
      if (a === undefined || b === undefined) continue;
      const spanY =
        ann.y !== undefined
          ? (yToPx(ann.y) ?? plotY) + (ann.offset ?? 0)
          : ann.position === "bottom"
            ? plotY + plotH + (ann.offset ?? 16)
            : plotY + (ann.offset ?? -12);
      const targetY =
        ann.guideToY !== undefined
          ? (yToPx(ann.guideToY) ?? (ctx.xAxisY ?? plotY + plotH))
          : (ctx.xAxisY ?? plotY + plotH);
      for (const gx of [a, b]) {
        out.push(
          el("line", {
            x1: crisp(gx),
            y1: crisp(spanY),
            x2: crisp(gx),
            y2: crisp(targetY),
            stroke: theme.ink,
            "stroke-width": theme.stroke.dropLine,
            "stroke-dasharray": theme.gridDash,
          }),
        );
      }
    } else if (ann.kind === "event" && ann.guide) {
      const gx = xToPx(ann.x);
      if (gx === undefined) continue;
      const isTop = ann.position === "top";
      const y1 = isTop ? plotY : (ctx.xAxisY ?? plotY + plotH);
      const y2 = ann.guideToY !== undefined ? (yToPx(ann.guideToY) ?? (isTop ? plotY + plotH : plotY)) : (isTop ? plotY + plotH : plotY);
      out.push(
        el("line", {
          x1: crisp(gx),
          y1: crisp(y1),
          x2: crisp(gx),
          y2: crisp(y2),
          stroke: theme.ink,
          "stroke-width": theme.stroke.dropLine,
          "stroke-dasharray": theme.gridDash,
        }),
      );
    }
  }
  return out;
}

export function renderAnnotationsOver(annotations: readonly KiceAnnotation[] | undefined, ctx: AnnotationContext): SvgElement[] {
  if (!annotations?.length) return [];
  const out: SvgElement[] = [];
  const { plotX, plotY, plotW, plotH, xToPx, yToPx, theme } = ctx;
  const plotBottom = plotY + plotH;
  const plotRight = plotX + plotW;

  for (const ann of annotations) {
    if (ann.kind === "hline") {
      const py = yToPx(Number(ann.value), ann.axis);
      if (py === undefined) continue;
      const cy = crisp(py);
      out.push(
        el("line", {
          x1: plotX,
          y1: cy,
          x2: plotRight,
          y2: cy,
          stroke: theme.ink,
          "stroke-width": theme.stroke.dropLine,
          "stroke-dasharray": lineDashArray(ann.lineStyle ?? "dashed"),
        }),
      );
      if (ann.label) {
        out.push(
          richText(ann.label, {
            x: plotRight - 4,
            y: cy - 7,
            anchor: "end",
            size: theme.fontSize.dataLabel - 1,
            theme,
            halo: true,
          }),
        );
      }
    } else if (ann.kind === "vline") {
      const px = xToPx(ann.value);
      if (px === undefined) continue;
      const cx = crisp(px);
      out.push(
        el("line", {
          x1: cx,
          y1: plotY,
          x2: cx,
          y2: plotBottom,
          stroke: theme.ink,
          "stroke-width": theme.stroke.dropLine,
          "stroke-dasharray": lineDashArray(ann.lineStyle ?? "dashed"),
        }),
      );
      if (ann.label) {
        out.push(
          richText(ann.label, {
            x: cx + 4,
            y: plotY + 10,
            anchor: "start",
            size: theme.fontSize.dataLabel - 1,
            theme,
            halo: true,
          }),
        );
      }
    } else if (ann.kind === "dropline") {
      const px = xToPx(ann.x);
      const py = yToPx(ann.y, ann.axis);
      if (px === undefined || py === undefined) continue;
      const toX = ann.toX !== false;
      const toY = ann.toY !== false;

      const xAxisBase = ctx.xAxisY ?? plotBottom;
      if (toY && ann.yLabel) {
        const rightSide = ann.yLabelSide ? ann.yLabelSide === "right" : ann.axis === "y2";
        out.push(
          richText(ann.yLabel, {
            x: rightSide ? plotRight + 6 : plotX - 6,
            y: py,
            anchor: rightSide ? "start" : "end",
            size: theme.fontSize.tick,
            voice: ann.voice,
            theme,
          }),
        );
      }
      if (toX && ann.xLabel) {
        const topSide = ann.xLabelSide === "top";
        out.push(
          richText(ann.xLabel, {
            x: px,
            y: topSide ? xAxisBase - 12 : xAxisBase + 13,
            anchor: "middle",
            size: theme.fontSize.tick,
            voice: ann.voice,
            theme,
            halo: ctx.xAxisY !== undefined,
          }),
        );
      }
      if (ann.dot) {
        out.push(el("circle", { cx: px, cy: py, r: ann.dotRadius ?? 3.2, fill: theme.ink }));
      }
      if (ann.label) {
        const [dx, dy] = ann.labelOffset ?? [14, -18];
        const lx = px + dx;
        const ly = py + dy;
        if (ann.leader) {
          // Stop leader line cleanly just outside the dot and label
          const dist = Math.hypot(dx, dy) || 1;
          const startPad = ann.dot ? 4.5 : 2;
          const endPad = 8;
          if (dist > startPad + endPad) {
            out.push(
              el("line", {
                x1: px + (dx / dist) * startPad,
                y1: py + (dy / dist) * startPad,
                x2: lx - (dx / dist) * endPad,
                y2: ly - (dy / dist) * endPad,
                stroke: theme.ink,
                "stroke-width": theme.stroke.leader,
              }),
            );
          }
        }
        out.push(
          richText(ann.label, {
            x: lx,
            y: ly,
            anchor: dx > 4 ? "start" : dx < -4 ? "end" : "middle",
            size: theme.fontSize.dataLabel,
            theme,
            halo: true,
          }),
        );
      }
    } else if (ann.kind === "callout") {
      const px = xToPx(ann.x);
      const py = yToPx(ann.y);
      if (px === undefined || py === undefined) continue;
      const dx = ann.dx ?? 0;
      const dy = ann.dy ?? -12;
      const lx = px + dx;
      const ly = py + dy;
      if (ann.leader && (dx !== 0 || dy !== 0)) {
        const dist = Math.hypot(dx, dy) || 1;
        out.push(
          el("line", {
            x1: px + (dx / dist) * 2,
            y1: py + (dy / dist) * 2,
            x2: lx - (dx / dist) * 8,
            y2: ly - (dy / dist) * 8,
            stroke: theme.ink,
            "stroke-width": theme.stroke.leader,
          }),
        );
      }
      const badge = renderCircledJamo(ann.text, lx, ly, theme.fontSize.dataLabel, theme, true);
      if (badge) {
        out.push(badge);
      } else {
        const lines = ann.text.split("\n");
        const lh = theme.fontSize.dataLabel * 1.18;
        const y0 = ly - ((lines.length - 1) * lh) / 2;
        const txtNodes = lines.map((line, li) =>
          richText(line, {
            x: lx,
            y: y0 + li * lh,
            anchor: ann.anchor ?? (dx > 4 ? "start" : dx < -4 ? "end" : "middle"),
            size: theme.fontSize.dataLabel,
            voice: ann.voice,
            theme,
            halo: true,
          }),
        );
        if (ann.rotate) {
          out.push(el("g", { transform: `rotate(${ann.rotate}, ${lx}, ${ly})` }, txtNodes));
        } else {
          out.push(...txtNodes);
        }
      }
    } else if (ann.kind === "arrow") {
      const x1 = xToPx(ann.x1);
      const y1 = yToPx(ann.y1);
      const x2 = xToPx(ann.x2);
      const y2 = yToPx(ann.y2);
      if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) continue;
      const strokeColor = ann.color ?? theme.ink;
      const arrowId = registerArrowMarker(ctx.defs, { ...theme, ink: strokeColor }, strokeColor === theme.ink ? "arrow" : `arrow-${strokeColor.replace(/[^a-zA-Z0-9]/g, "")}`);
      const dist = Math.hypot(x2 - x1, y2 - y1) || 1;
      const padStart = ann.startDot ? 4 : 0;
      const padEnd = ann.endDot ? 4.5 : 0;
      const ux = (x2 - x1) / dist;
      const uy = (y2 - y1) / dist;
      out.push(
        el("line", {
          x1: x1 + ux * padStart,
          y1: y1 + uy * padStart,
          x2: x2 - ux * padEnd,
          y2: y2 - uy * padEnd,
          stroke: strokeColor,
          "stroke-width": ann.strokeWidth ?? 1.4,
          "marker-end": `url(#${arrowId})`,
        }),
      );
      if (ann.startDot) out.push(el("circle", { cx: x1, cy: y1, r: 3.1, fill: theme.ink }));
      if (ann.endDot) out.push(el("circle", { cx: x2, cy: y2, r: 3.1, fill: theme.ink }));
      if (ann.startLabel) {
        const [sdx, sdy] = ann.startLabelOffset ?? [-10, 0];
        out.push(richText(ann.startLabel, { x: x1 + sdx, y: y1 + sdy, anchor: sdx < -3 ? "end" : sdx > 3 ? "start" : "middle", size: theme.fontSize.dataLabel, voice: ann.voice, theme, halo: true }));
      }
      if (ann.endLabel) {
        const [edx, edy] = ann.endLabelOffset ?? [10, 0];
        out.push(richText(ann.endLabel, { x: x2 + edx, y: y2 + edy, anchor: edx < -3 ? "end" : edx > 3 ? "start" : "middle", size: theme.fontSize.dataLabel, voice: ann.voice, theme, halo: true }));
      }
      if (ann.label) {
        const [ldx, ldy] = ann.labelOffset ?? [0, -12];
        out.push(richText(ann.label, { x: (x1 + x2) / 2 + ldx, y: (y1 + y2) / 2 + ldy, anchor: "middle", size: theme.fontSize.dataLabel - 0.5, voice: ann.voice ?? "gothic", theme, halo: true }));
      }
    } else if (ann.kind === "span") {
      const arrowMode = ann.arrows ?? "both";
      const endId = registerArrowMarker(ctx.defs, theme, "span-arrow-end", 0.72);
      const startId = registerStartArrowMarker(ctx.defs, theme, "span-arrow-start", 0.72);
      const strokeW = theme.stroke.tick * 1.1;

      if (ann.orientation === "vertical") {
        const a = yToPx(Number(ann.from));
        const b = yToPx(Number(ann.to));
        if (a === undefined || b === undefined) continue;
        const y0 = Math.min(a, b);
        const y1 = Math.max(a, b);
        const sx = crisp(
          ann.x !== undefined
            ? (xToPx(ann.x) ?? plotRight) + (ann.offset ?? 0)
            : ann.position === "left"
              ? plotX + (ann.offset ?? -14)
              : plotRight + (ann.offset ?? 14),
        );
        if (ann.endCaps) {
          for (const cy of [y0, y1]) {
            out.push(el("line", { x1: sx - 5, y1: crisp(cy), x2: sx + 5, y2: crisp(cy), stroke: theme.ink, "stroke-width": strokeW }));
          }
        }
        out.push(
          el("line", {
            x1: sx,
            y1: y0 + (arrowMode === "both" ? 1 : 0),
            x2: sx,
            y2: y1 - (arrowMode === "both" ? 1 : 0),
            stroke: theme.ink,
            "stroke-width": strokeW,
            "marker-start": arrowMode === "both" ? `url(#${startId})` : undefined,
            "marker-end": arrowMode === "both" ? `url(#${endId})` : undefined,
          }),
        );
        if (ann.label) {
          const lpos = ann.labelPosition ?? "right";
          const lx = lpos === "left" ? sx - 6 : lpos === "middle" ? sx : sx + 6;
          out.push(
            richText(ann.label, {
              x: lx,
              y: (y0 + y1) / 2,
              anchor: lpos === "left" ? "end" : lpos === "middle" ? "middle" : "start",
              size: theme.fontSize.dataLabel - 0.5,
              voice: ann.voice,
              theme,
              halo: lpos === "middle",
            }),
          );
        }
        continue;
      }

      const a = xToPx(ann.from);
      const b = xToPx(ann.to);
      if (a === undefined || b === undefined) continue;
      const x0 = Math.min(a, b);
      const x1 = Math.max(a, b);
      const sy = crisp(
        ann.y !== undefined
          ? (yToPx(ann.y) ?? plotY) + (ann.offset ?? 0)
          : ann.position === "bottom"
            ? plotBottom + (ann.offset ?? 16)
            : plotY + (ann.offset ?? -12),
      );

      if (ann.endCaps) {
        for (const cx of [x0, x1]) {
          out.push(el("line", { x1: crisp(cx), y1: sy - 5, x2: crisp(cx), y2: sy + 5, stroke: theme.ink, "stroke-width": strokeW }));
        }
      }

      if (arrowMode === "inward") {
        const stub = 12;
        out.push(
          el("line", { x1: x0 - stub, y1: sy, x2: x0 - 1, y2: sy, stroke: theme.ink, "stroke-width": strokeW, "marker-end": `url(#${endId})` }),
          el("line", { x1: x1 + stub, y1: sy, x2: x1 + 1, y2: sy, stroke: theme.ink, "stroke-width": strokeW, "marker-end": `url(#${endId})` }),
        );
      } else {
        out.push(
          el("line", {
            x1: x0 + (arrowMode === "both" ? 1 : 0),
            y1: sy,
            x2: x1 - (arrowMode === "both" ? 1 : 0),
            y2: sy,
            stroke: theme.ink,
            "stroke-width": strokeW,
            "marker-start": arrowMode === "both" ? `url(#${startId})` : undefined,
            "marker-end": arrowMode === "both" ? `url(#${endId})` : undefined,
          }),
        );
      }

      if (ann.label) {
        const lpos = ann.labelPosition ?? "above";
        const ly = lpos === "below" ? sy + theme.fontSize.dataLabel * 0.75 : lpos === "middle" ? sy : sy - theme.fontSize.dataLabel * 0.65;
        out.push(
          richText(ann.label, {
            x: (x0 + x1) / 2,
            y: ly,
            anchor: "middle",
            size: theme.fontSize.dataLabel - 0.5,
            voice: ann.voice,
            theme,
            halo: lpos === "middle",
          }),
        );
      }
    } else if (ann.kind === "event") {
      const gx = xToPx(ann.x);
      if (gx === undefined) continue;
      const isTop = ann.position === "top";
      const arrowId = registerArrowMarker(ctx.defs, theme, "event-arrow", 0.75);
      const len = 14;
      const off = ann.offset ?? 0;
      const axisY = isTop ? plotY - off : (ctx.xAxisY ?? plotBottom) + off;
      const startY = isTop ? axisY - len - 2 : axisY + len + 2;
      const endY = isTop ? axisY - 1.5 : axisY + 1.5;
      out.push(
        el("line", {
          x1: crisp(gx),
          y1: crisp(startY),
          x2: crisp(gx),
          y2: crisp(endY),
          stroke: theme.ink,
          "stroke-width": theme.stroke.axis * 0.9,
          "marker-end": `url(#${arrowId})`,
        }),
      );
      if (ann.label) {
        const lines = ann.label.split("\n");
        const fs = theme.fontSize.tick - 0.5;
        const lh = fs * 1.15;
        lines.forEach((line, li) => {
          const ly = isTop
            ? startY - 6 - (lines.length - 1 - li) * lh
            : startY + 9 + li * lh;
          out.push(
            richText(line, {
              x: gx,
              y: ly,
              anchor: "middle",
              size: fs,
              voice: ann.voice,
              theme,
            }),
          );
        });
      }
    }
  }
  return out;
}
