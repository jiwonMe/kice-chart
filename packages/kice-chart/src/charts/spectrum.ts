/**
 * kice-spectrum: Atomic Emission & Absorption Line Spectra
 * Covers KICE reference: 스펙트럼선 위치 (8 refs, e.g. 2023-JUN-physics1-Q07-F02)
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { scaleLinear, ticksFor } from "../core/scale";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, measureText, renderCircledJamo, richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceSpectrumSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKiceSpectrum(spec: KiceSpectrumSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);
  const W = spec.width ?? 310;

  const hasStripLabels = spec.strips.some((s) => Boolean(s.label));
  const leftM = pad + (hasStripLabels ? Math.max(...spec.strips.map((s) => measureText(s.label ?? "", theme.fontSize.axisLabel))) + 14 : 20);
  const rightM = pad + 20;

  const stripH = 26;
  const stripGap = 38;
  const axisTopH = (spec.axisLabel ? 22 : 4) + 24;
  const topY = pad + chrome.topTitleH + axisTopH;
  const stripsTotalH = spec.strips.length * stripH + Math.max(0, spec.strips.length - 1) * stripGap;
  const H = spec.height ?? Math.round(topY + stripsTotalH + 14 + chrome.bottomFooterH + pad);

  const x0 = leftM;
  const x1 = W - rightM;
  const xScale = scaleLinear(spec.domain, [x0, x1]);
  const ticks = spec.ticks ?? ticksFor(spec.domain[0], spec.domain[1], 4);
  const axisY = topY - 7;

  const body: SvgChild[] = [];

  // Top wavelength axis (upward ticks + label)
  const axisNodes: SvgElement[] = [
    el("line", { x1: x0, y1: crisp(axisY), x2: x1, y2: crisp(axisY), stroke: theme.ink, "stroke-width": theme.stroke.axis }),
  ];
  for (const tv of ticks) {
    const px = xScale(tv);
    axisNodes.push(
      el("line", { x1: crisp(px), y1: crisp(axisY), x2: crisp(px), y2: crisp(axisY) - 5, stroke: theme.ink, "stroke-width": theme.stroke.tick }),
      richText(formatKiceNumber(tv), { x: px, y: axisY - 14, anchor: "middle", size: theme.fontSize.tick, theme }),
    );
  }
  if (spec.axisLabel) {
    axisNodes.push(
      richText(spec.axisLabel, {
        x: x1 + 8,
        y: axisY - 33,
        anchor: "end",
        size: theme.fontSize.axisLabel,
        theme,
      }),
    );
  }
  body.push(el("g", { class: "kc-spectrum-axis" }, axisNodes));

  const stripYOf = (i: number) => topY + i * (stripH + stripGap);

  // Dashed alignment connectors between strips
  if (spec.connectors?.length) {
    const connNodes: SvgElement[] = [];
    for (const c of spec.connectors) {
      const px = crisp(xScale(c.value));
      const fromI = c.fromStrip ?? 0;
      const toI = c.toStrip ?? spec.strips.length - 1;
      connNodes.push(
        el("line", {
          x1: px,
          y1: stripYOf(fromI) + stripH,
          x2: px,
          y2: stripYOf(toI),
          stroke: theme.inkMuted,
          "stroke-width": theme.stroke.dropLine,
          "stroke-dasharray": "3 2",
        }),
      );
    }
    body.push(el("g", { class: "kc-spectrum-connectors" }, connNodes));
  }

  // Spectrum strips
  spec.strips.forEach((strip, si) => {
    const sy = stripYOf(si);
    const isEmission = strip.kind === "emission";
    const bgFill = isEmission ? "#000000" : "#CCCCCC";
    const lineFill = isEmission ? "#FFFFFF" : "#000000";

    const nodes: SvgElement[] = [
      el("rect", { x: x0, y: sy, width: x1 - x0, height: stripH, fill: bgFill, stroke: "none" }),
    ];

    if (strip.label) {
      nodes.push(
        richText(strip.label, {
          x: x0 - 8,
          y: sy + stripH / 2,
          anchor: "end",
          size: theme.fontSize.axisLabel,
          voice: "gothic",
          theme,
        }),
      );
    }

    for (const ln of strip.lines) {
      const lx = xScale(ln.value);
      const lw = ln.width ?? 2.2;
      nodes.push(
        el("line", {
          x1: lx,
          y1: sy,
          x2: lx,
          y2: sy + stripH,
          stroke: lineFill,
          "stroke-width": lw,
        }),
      );
      if (ln.badge) {
        const by = sy + stripH + 17;
        nodes.push(el("line", { x1: crisp(lx), y1: sy + stripH, x2: crisp(lx), y2: by - 9, stroke: theme.ink, "stroke-width": theme.stroke.leader }));
        const badge = renderCircledJamo(ln.badge, lx, by, theme.fontSize.dataLabel, theme);
        if (badge) nodes.push(badge);
        else nodes.push(richText(ln.badge, { x: lx, y: by, anchor: "middle", size: theme.fontSize.dataLabel, theme }));
      } else if (ln.label) {
        nodes.push(richText(ln.label, { x: lx, y: sy + stripH + 14, anchor: "middle", size: theme.fontSize.dataLabel - 1, theme }));
      }
    }

    body.push(el("g", { class: "kc-spectrum-strip" }, nodes));
  });

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
