/**
 * kice-elevation-zone: Mountain Cross-Section Altitude Vegetation / Distribution Zones
 * Covers KICE reference: 단면 위 고도별 분포대 (2 refs, e.g. 2026-JUN-biology1-Q20-F01)
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { registerAxisArrowMarker, resolveFill } from "../core/patterns";
import { scaleLinear } from "../core/scale";
import { crisp, DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { richText, verticalStackText, verticalStackWidth } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceElevationZoneSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKiceElevationZone(spec: KiceElevationZoneSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);
  const W = spec.width ?? 270;
  const H = spec.height ?? Math.round(215 + chrome.topTitleH + chrome.bottomFooterH);

  const yLabel = spec.yLabel ?? "고도(상댓값)";
  const yLabelW = verticalStackWidth(yLabel, theme.fontSize.axisLabel);
  const leftM = pad + Math.ceil(yLabelW) + 12;
  const rightM = pad + 56;
  const topM = pad + chrome.topTitleH + 18;
  const bottomM = pad + 24 + chrome.bottomFooterH;
  const plotX = leftM;
  const plotY = topM;
  const plotW = Math.max(100, W - leftM - rightM);
  const plotH = Math.max(100, H - topM - bottomM);

  const yScale = scaleLinear([0, 100], [plotY + plotH, plotY + 10]);
  const peakX = plotX + plotW * 0.52;
  const baseLeftX = plotX + 8;
  const baseRightX = plotX + plotW - 4;

  // Smooth organic mountain profile (left slope x(alt) and right slope x(alt) for altitude 0..100)
  const leftSlopeX = (alt: number) => {
    const t = Math.max(0, Math.min(1, alt / 100));
    const wobble = Math.sin(t * Math.PI * 3) * 2.2 * (1 - t);
    return baseLeftX + (peakX - baseLeftX) * Math.pow(t, 0.88) + wobble;
  };
  const rightSlopeX = (alt: number) => {
    const t = Math.max(0, Math.min(1, alt / 100));
    const wobble = Math.sin(t * Math.PI * 2.5) * 2.4 * (1 - t);
    return baseRightX - (baseRightX - peakX) * Math.pow(t, 0.9) + wobble;
  };

  // Build smooth mountain silhouette path
  const mountainPath = (): string => {
    const pts: string[] = [];
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * 100;
      pts.push(`${i === 0 ? "M" : "L"} ${n(leftSlopeX(a))} ${n(yScale(a))}`);
    }
    for (let i = steps - 1; i >= 0; i--) {
      const a = (i / steps) * 100;
      pts.push(`L ${n(rightSlopeX(a))} ${n(yScale(a))}`);
    }
    pts.push("Z");
    return pts.join(" ");
  };

  const mPath = mountainPath();
  const clipId = defs.add("clip-mountain", el("clipPath", {}, el("path", { d: mPath })));
  const arrowId = registerAxisArrowMarker(defs, theme);
  const body: SvgChild[] = [];

  // Zone bands clipped inside the mountain silhouette
  const zoneFills: SvgElement[] = [];
  const boundaryLines: SvgElement[] = [];
  const labelNodes: SvgElement[] = [];
  let prevLeft = 0;
  let prevRight = 0;

  spec.zones.forEach((z, i) => {
    const yL0 = yScale(prevLeft);
    const yR0 = yScale(prevRight);
    const yL1 = yScale(z.leftTop);
    const yR1 = yScale(z.rightTop);

    if (z.fill) {
      zoneFills.push(
        el("polygon", {
          points: `${n(plotX)},${n(yL0)} ${n(plotX + plotW)},${n(yR0)} ${n(plotX + plotW)},${n(yR1)} ${n(plotX)},${n(yL1)}`,
          fill: resolveFill(z.fill, defs, theme, i),
          stroke: "none",
        }),
      );
    }
    if (z.leftTop < 99 || z.rightTop < 99) {
      boundaryLines.push(
        el("line", {
          x1: plotX,
          y1: yL1,
          x2: plotX + plotW,
          y2: yR1,
          stroke: theme.ink,
          "stroke-width": 1.35,
        }),
      );
    }

    const midAlt = (prevLeft + prevRight + z.leftTop + z.rightTop) / 4;
    const midY = yScale(midAlt);
    const spanW = rightSlopeX(midAlt) - leftSlopeX(midAlt);
    const placeOut = z.outside ?? spanW < 58;

    if (placeOut) {
      const lx = plotX + plotW - 2;
      const ly = midY - 6;
      labelNodes.push(
        el("line", { x1: (leftSlopeX(midAlt) + rightSlopeX(midAlt)) / 2, y1: midY, x2: lx - 4, y2: ly, stroke: theme.ink, "stroke-width": theme.stroke.leader }),
        richText(z.label, { x: lx, y: ly, anchor: "start", size: theme.fontSize.dataLabel - 0.5, voice: "gothic", theme }),
      );
    } else {
      labelNodes.push(
        richText(z.label, {
          x: (leftSlopeX(midAlt) + rightSlopeX(midAlt)) / 2,
          y: midY,
          anchor: "middle",
          size: theme.fontSize.dataLabel - 0.5,
          voice: "gothic",
          theme,
          halo: Boolean(z.fill),
        }),
      );
    }

    prevLeft = z.leftTop;
    prevRight = z.rightTop;
  });

  body.push(
    el("g", { class: "kc-elevation-bands", "clip-path": `url(#${clipId})` }, [...zoneFills, ...boundaryLines]),
    el("path", { d: mPath, fill: "none", stroke: theme.ink, "stroke-width": 1.75, "stroke-linejoin": "round" }),
    el("g", { class: "kc-elevation-labels" }, labelNodes),
  );

  // Upward altitude arrow axis + flat base line + 북 / 남 labels
  body.push(
    el("line", { x1: crisp(plotX), y1: crisp(plotY + plotH), x2: crisp(plotX), y2: plotY - 6, stroke: theme.ink, "stroke-width": theme.stroke.axis, "marker-end": `url(#${arrowId})` }),
    el("line", { x1: crisp(plotX), y1: crisp(plotY + plotH), x2: plotX + plotW + 6, y2: crisp(plotY + plotH), stroke: theme.ink, "stroke-width": theme.stroke.axis }),
    verticalStackText(yLabel, { x: pad + yLabelW / 2, cy: plotY + plotH * 0.45, voice: "gothic", theme }),
    richText(spec.leftEndLabel ?? "북", { x: baseLeftX, y: plotY + plotH + 14, anchor: "middle", size: theme.fontSize.axisLabel, voice: "gothic", theme }),
    richText(spec.rightEndLabel ?? "남", { x: baseRightX, y: plotY + plotH + 14, anchor: "middle", size: theme.fontSize.axisLabel, voice: "gothic", theme }),
  );

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
