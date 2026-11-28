/**
 * kice-pie: Proportion Pie / Donut / Concentric Dual-Ring Pie Chart
 * Covers KICE reference: 구성비 원·도넛 그래프 (34, including 2027-CSAT-earth2-Q10-F02 dual-ring pie)
 */

import { buildKiceDocument, measureChrome, renderUnitBox } from "../core/frame";
import { measureLegendBox, renderLegendBox } from "../core/legend";
import { DEFAULT_BAR_FILLS, resolveFill } from "../core/patterns";
import { DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, measureText, renderCircledJamo, richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceLegendItem, KicePieSlice, KicePieSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

function polar(cx: number, cy: number, r: number, degFromTop: number): { x: number; y: number } {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function annularArcPath(cx: number, cy: number, rInner: number, rOuter: number, startDeg: number, endDeg: number): string {
  const sweep = endDeg - startDeg;
  if (sweep >= 359.99) {
    // Full circle split into two 180° arcs
    const p1 = polar(cx, cy, rOuter, startDeg);
    const p2 = polar(cx, cy, rOuter, startDeg + 180);
    if (rInner <= 0.1) {
      return `M ${n(p1.x)} ${n(p1.y)} A ${n(rOuter)} ${n(rOuter)} 0 1 1 ${n(p2.x)} ${n(p2.y)} A ${n(rOuter)} ${n(rOuter)} 0 1 1 ${n(p1.x)} ${n(p1.y)} Z`;
    }
    const q1 = polar(cx, cy, rInner, startDeg);
    const q2 = polar(cx, cy, rInner, startDeg + 180);
    return `M ${n(p1.x)} ${n(p1.y)} A ${n(rOuter)} ${n(rOuter)} 0 1 1 ${n(p2.x)} ${n(p2.y)} A ${n(rOuter)} ${n(rOuter)} 0 1 1 ${n(p1.x)} ${n(p1.y)} Z M ${n(q1.x)} ${n(q1.y)} A ${n(rInner)} ${n(rInner)} 0 1 0 ${n(q2.x)} ${n(q2.y)} A ${n(rInner)} ${n(rInner)} 0 1 0 ${n(q1.x)} ${n(q1.y)} Z`;
  }

  const large = sweep > 180 ? 1 : 0;
  const o0 = polar(cx, cy, rOuter, startDeg);
  const o1 = polar(cx, cy, rOuter, endDeg);

  if (rInner <= 0.1) {
    return `M ${n(cx)} ${n(cy)} L ${n(o0.x)} ${n(o0.y)} A ${n(rOuter)} ${n(rOuter)} 0 ${large} 1 ${n(o1.x)} ${n(o1.y)} Z`;
  }
  const i1 = polar(cx, cy, rInner, endDeg);
  const i0 = polar(cx, cy, rInner, startDeg);
  return [
    `M ${n(o0.x)} ${n(o0.y)}`,
    `A ${n(rOuter)} ${n(rOuter)} 0 ${large} 1 ${n(o1.x)} ${n(o1.y)}`,
    `L ${n(i1.x)} ${n(i1.y)}`,
    `A ${n(rInner)} ${n(rInner)} 0 ${large} 0 ${n(i0.x)} ${n(i0.y)}`,
    "Z",
  ].join(" ");
}

export function renderKicePie(spec: KicePieSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);
  const hasOuter = Boolean(spec.outerSlices && spec.outerSlices.length > 0);
  const startBase = spec.startAngle ?? 0;

  const legendPos = spec.legend?.position ?? "none";
  const legendItems: KiceLegendItem[] =
    spec.legend?.items ??
    spec.slices.map((s, i) => ({
      label: s.label,
      kind: "bar" as const,
      fill: s.fill ?? DEFAULT_BAR_FILLS[i % DEFAULT_BAR_FILLS.length],
    }));
  const legendLayout = spec.legend?.layout ?? (legendPos === "bottom" || legendPos === "top" ? "row" : "column");
  const legendMetrics = legendPos !== "none" ? measureLegendBox(legendItems, legendLayout, theme) : { width: 0, height: 0, layout: legendLayout };
  const bottomLegendH = legendPos === "bottom" && legendMetrics.height > 0 ? legendMetrics.height + 10 : 0;

  const W = spec.width ?? (hasOuter ? 340 : 300);
  const outsideLabels = [
    ...spec.slices.filter((s) => s.outside).map((s) => s.label),
    ...(spec.outerSlices ?? []).filter((s) => s.outside).map((s) => s.label),
  ];
  const maxOutsideW = outsideLabels.length > 0 ? Math.max(...outsideLabels.map((l) => measureText(l, theme.fontSize.dataLabel))) : 28;
  const labelSidePad = Math.min(82, Math.max(46, Math.ceil(maxOutsideW + 18)));
  const maxR = Math.max(48, Math.min(126, (W - pad * 2 - labelSidePad * 2) / 2));
  const topSpace = pad + chrome.topTitleH + 18;
  const bottomSpace = pad + 12 + bottomLegendH + chrome.bottomFooterH;
  const H = spec.height ?? Math.round(topSpace + maxR * 2 + bottomSpace);

  const cx = W / 2;
  const cy = topSpace + (H - topSpace - bottomSpace) / 2;
  const rOuter = Math.min(maxR, (H - topSpace - bottomSpace) / 2);
  const rMid = hasOuter ? rOuter * 0.57 : rOuter;
  const rInner = hasOuter ? 0 : rOuter * Math.max(0, Math.min(0.7, spec.innerRadiusRatio ?? 0));

  const body: SvgChild[] = [];
  const sliceNodes: SvgElement[] = [];
  const labelNodes: SvgElement[] = [];

  const drawRing = (slices: readonly KicePieSlice[], rIn: number, rOut: number, isOuterRing: boolean) => {
    const total = slices.reduce((acc, s) => acc + Math.max(0, s.value), 0) || 1;
    let curDeg = startBase;

    slices.forEach((slice, i) => {
      const frac = Math.max(0, slice.value) / total;
      const sweep = frac * 360;
      const midDeg = curDeg + sweep / 2;
      const fill = resolveFill(
        slice.fill ?? (isOuterRing ? "solid-white" : DEFAULT_BAR_FILLS[i % DEFAULT_BAR_FILLS.length]),
        defs,
        theme,
        i,
      );

      sliceNodes.push(
        el("path", {
          d: annularArcPath(cx, cy, rIn, rOut, curDeg, curDeg + sweep),
          fill,
          stroke: theme.ink,
          "stroke-width": theme.stroke.frame,
          "stroke-linejoin": "round",
        }),
      );

      // Slice label placement: inside if wide enough, otherwise outside with thin straight leader line
      const lines: string[] = [];
      if (slice.displayValue !== undefined) {
        lines.push(...slice.displayValue.split("\n"));
      } else {
        if (slice.label) lines.push(slice.label);
        if (spec.showValues !== false && !isOuterRing) {
          lines.push(formatKiceNumber(slice.value));
        }
      }

      const maxLineW = Math.max(...lines.map((l) => measureText(l, theme.fontSize.dataLabel)), 10);
      const rMidLabel = (rIn + rOut) / 2;
      const arcChord = 2 * rMidLabel * Math.sin(((Math.min(sweep, 160) / 2) * Math.PI) / 180);
      const ringThickness = rOut - rIn;
      const forceOut = slice.outside ?? (isOuterRing ? sweep < 38 || arcChord < maxLineW * 0.72 : sweep < 26 || ringThickness < 22);

      if (!forceOut) {
        const pt = polar(cx, cy, rIn <= 0.1 ? rOut * 0.56 : rMidLabel, midDeg);
        const lh = theme.fontSize.dataLabel * 1.32;
        const y0 = pt.y - ((lines.length - 1) * lh) / 2;
        const needsHalo = !isOuterRing && fill !== theme.fills.white && fill !== theme.fills.light;
        lines.forEach((line, li) => {
          const badge = renderCircledJamo(line, pt.x, y0 + li * lh, theme.fontSize.dataLabel, theme, !isOuterRing && fill !== theme.fills.white);
          if (badge) {
            labelNodes.push(badge);
          } else {
            labelNodes.push(
              richText(line, {
                x: pt.x,
                y: y0 + li * lh,
                anchor: "middle",
                baseline: "central",
                size: theme.fontSize.dataLabel,
                voice: isOuterRing ? "gothic" : "serif",
                theme,
                halo: needsHalo,
                haloWidth: 3.2,
              }),
            );
          }
        });
      } else {
        const pEdge = polar(cx, cy, rOut - 4, midDeg);
        const pOut = polar(cx, cy, rOut + 14, midDeg);
        const onRight = Math.sin((midDeg * Math.PI) / 180) >= -0.05;
        labelNodes.push(
          el("line", {
            x1: pEdge.x,
            y1: pEdge.y,
            x2: pOut.x,
            y2: pOut.y,
            stroke: theme.ink,
            "stroke-width": theme.stroke.leader,
          }),
        );
        const tx = pOut.x + (onRight ? 4 : -4);
        const lh = theme.fontSize.dataLabel * 1.15;
        const y0 = pOut.y - ((lines.length - 1) * lh) / 2;
        lines.forEach((line, li) => {
          labelNodes.push(
            richText(line, {
              x: tx,
              y: y0 + li * lh,
              anchor: onRight ? "start" : "end",
              baseline: "central",
              size: theme.fontSize.dataLabel,
              voice: isOuterRing ? "gothic" : "serif",
              theme,
            }),
          );
        });
      }

      curDeg += sweep;
    });
  };

  if (hasOuter) {
    drawRing(spec.outerSlices!, rMid, rOuter, true);
    drawRing(spec.slices, 0, rMid, false);
  } else {
    drawRing(spec.slices, rInner, rOuter, false);
  }

  body.push(el("g", { class: "kc-pie-slices" }, sliceNodes));
  body.push(el("g", { class: "kc-pie-labels" }, labelNodes));

  if (spec.centerLabel && rInner > 12) {
    const lines = spec.centerLabel.split("\n");
    const lh = theme.fontSize.dataLabel * 1.2;
    const y0 = cy - ((lines.length - 1) * lh) / 2;
    lines.forEach((line, li) => {
      body.push(
        richText(line, {
          x: cx,
          y: y0 + li * lh,
          anchor: "middle",
          baseline: "central",
          size: theme.fontSize.dataLabel,
          theme,
        }),
      );
    });
  }

  if (spec.unitBox) {
    body.push(renderUnitBox(spec.unitBox, W - pad, cy + rOuter - 20, theme, "end"));
  }

  if (legendPos === "bottom" && legendItems.length > 0) {
    const leg = renderLegendBox({
      items: legendItems,
      x: (W - legendMetrics.width) / 2,
      y: H - pad - chrome.bottomFooterH - legendMetrics.height - 2,
      layout: legendLayout,
      framed: spec.legend?.framed,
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
