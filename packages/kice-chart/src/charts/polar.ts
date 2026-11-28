/**
 * kice-polar: Radial Axis / Polar / Radar Chart (Single or Multi-Panel Choice Grid)
 * Covers KICE reference: 방사축·극좌표 그래프 (9 refs, e.g. 2027-CSAT-hangukji-Q18-F02)
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { measureLegendBox, renderLegendBox } from "../core/legend";
import { DEFAULT_LINE_STYLES, lineDashArray, registerAxisArrowMarker, renderMarker, resolveFill } from "../core/patterns";
import { DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { renderCircledJamo, richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceLegendItem, KicePolarPanel, KicePolarSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKicePolar(spec: KicePolarSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);
  const panels: KicePolarPanel[] = spec.panels && spec.panels.length > 0 ? spec.panels : [{ series: spec.series ?? [] }];
  const nPanels = panels.length;
  const cols = spec.columns ?? (nPanels <= 3 ? nPanels : 3);
  const rows = Math.ceil(nPanels / cols);
  const nAxes = Math.max(3, spec.axes.length);
  const maxVal = spec.maxValue ?? Math.max(...panels.flatMap((p) => p.series.flatMap((s) => s.values)), 1);

  const cellW = nPanels === 1 ? 260 : 185;
  const cellH = nPanels === 1 ? 230 : 168;
  const gap = 14;
  const W = spec.width ?? pad * 2 + cols * cellW + (cols - 1) * gap;

  const sampleSeries = panels[0]?.series ?? [];
  const legendPos = spec.legend?.position ?? (sampleSeries.length > 1 ? "bottom" : "none");
  const legendItems: KiceLegendItem[] =
    spec.legend?.items ??
    sampleSeries.map((s, i) => ({
      label: s.label,
      kind: "line" as const,
      lineStyle: s.lineStyle ?? DEFAULT_LINE_STYLES[i % DEFAULT_LINE_STYLES.length],
      marker: s.marker ?? "none",
    }));
  const legendLayout = spec.legend?.layout ?? (legendPos === "bottom" ? "row" : "column");
  const legendMetrics = legendPos !== "none" ? measureLegendBox(legendItems, legendLayout, theme) : { width: 0, height: 0, layout: legendLayout };
  const bottomLegendH = legendPos === "bottom" && legendMetrics.height > 0 ? legendMetrics.height + 10 : 0;

  const H = spec.height ?? Math.round(pad * 2 + chrome.topTitleH + rows * cellH + (rows - 1) * gap + bottomLegendH + chrome.bottomFooterH);
  const arrowId = spec.axisArrows !== false ? registerAxisArrowMarker(defs, theme) : null;
  const body: SvgChild[] = [];

  const innerW = W - pad * 2 - (cols - 1) * gap;
  const slotW = innerW / cols;
  const rAxis = Math.min(slotW * 0.25, cellH * 0.29);

  panels.forEach((panel, pi) => {
    const col = pi % cols;
    const row = Math.floor(pi / cols);
    const ox = pad + col * (slotW + gap);
    const oy = pad + chrome.topTitleH + row * (cellH + gap);
    const cx = ox + slotW / 2;
    const cy = oy + cellH * 0.5;
    const pNodes: SvgElement[] = [];

    // Choice badge (①, ②, ③...)
    if (panel.badge) {
      const badge = renderCircledJamo(panel.badge, ox + 12, oy + 16, theme.fontSize.axisLabel, theme);
      if (badge) pNodes.push(badge);
      else pNodes.push(richText(panel.badge, { x: ox + 12, y: oy + 16, anchor: "middle", size: theme.fontSize.axisLabel, theme }));
    }

    // Optional reference rings
    const rings = spec.rings ?? 0;
    for (let ri = 1; ri <= rings; ri++) {
      const rr = (rAxis * ri) / rings;
      pNodes.push(
        el("circle", {
          cx,
          cy,
          r: rr,
          fill: "none",
          stroke: theme.grid,
          "stroke-width": theme.stroke.grid,
          "stroke-dasharray": theme.gridDash,
        }),
      );
    }

    // Radial axes from center outward
    const centerGap = spec.centerLabel ? 14 : 0;
    for (let ai = 0; ai < nAxes; ai++) {
      const angle = ((ai * 360) / nAxes - 90) * (Math.PI / 180);
      const x0 = cx + Math.cos(angle) * centerGap;
      const y0 = cy + Math.sin(angle) * centerGap;
      const x1 = cx + Math.cos(angle) * (rAxis + 8);
      const y1 = cy + Math.sin(angle) * (rAxis + 8);
      pNodes.push(
        el("line", {
          x1: x0,
          y1: y0,
          x2: x1,
          y2: y1,
          stroke: theme.ink,
          "stroke-width": 0.9,
          "marker-end": arrowId ? `url(#${arrowId})` : undefined,
        }),
      );
      if (spec.outerEndLabel) {
        const ex = cx + Math.cos(angle) * (rAxis + 19);
        const ey = cy + Math.sin(angle) * (rAxis + 19);
        pNodes.push(
          richText(spec.outerEndLabel, {
            x: ex,
            y: ey,
            anchor: "middle",
            size: theme.fontSize.tick - 2,
            theme,
          }),
        );
      }
      // Axis category label placed between axes or at outer tip
      const labelAngle = spec.outerEndLabel && nAxes === 3 ? angle + Math.PI / nAxes : angle;
      const labelDist = spec.outerEndLabel && nAxes === 3 ? rAxis + 32 : rAxis + 22;
      const lx = cx + Math.cos(labelAngle) * labelDist;
      const ly = cy + Math.sin(labelAngle) * labelDist;
      const lines = spec.axes[ai].split("\n");
      const lh = (theme.fontSize.dataLabel - 1.5) * 1.18;
      const ly0 = ly - ((lines.length - 1) * lh) / 2;
      lines.forEach((line, li) => {
        pNodes.push(
          richText(line, {
            x: lx,
            y: ly0 + li * lh,
            anchor: "middle",
            size: theme.fontSize.dataLabel - 1.5,
            voice: "gothic",
            theme,
          }),
        );
      });
    }

    if (spec.centerLabel) {
      pNodes.push(
        richText(spec.centerLabel, {
          x: cx,
          y: cy,
          anchor: "middle",
          size: theme.fontSize.tick - 2,
          theme,
        }),
      );
    }

    // Series shapes (concentric circle OR radar polygon)
    panel.series.forEach((s, si) => {
      const dash = lineDashArray(s.lineStyle ?? DEFAULT_LINE_STYLES[si % DEFAULT_LINE_STYLES.length]);
      const allEqual = s.values.length > 0 && s.values.every((v) => Math.abs(v - s.values[0]) < 1e-6);
      if (s.shape === "circle" || (s.shape === undefined && allEqual)) {
        const r = Math.max(4, (s.values[0] / maxVal) * rAxis);
        pNodes.push(
          el("circle", {
            cx,
            cy,
            r,
            fill: s.fill ? resolveFill(s.fill, defs, theme, si) : "none",
            "fill-opacity": s.fill ? (s.fillOpacity ?? 0.25) : undefined,
            stroke: theme.ink,
            "stroke-width": theme.stroke.dataLine,
            "stroke-dasharray": dash,
          }),
        );
      } else {
        const pts = s.values.slice(0, nAxes).map((v, ai) => {
          const angle = ((ai * 360) / nAxes - 90) * (Math.PI / 180);
          const r = (v / maxVal) * rAxis;
          return { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
        });
        if (pts.length > 2) {
          const d = `${pts.map((p, i) => `${i === 0 ? "M" : "L"} ${n(p.x)} ${n(p.y)}`).join(" ")} Z`;
          pNodes.push(
            el("path", {
              d,
              fill: s.fill ? resolveFill(s.fill, defs, theme, si) : "none",
              "fill-opacity": s.fill ? (s.fillOpacity ?? 0.25) : undefined,
              stroke: theme.ink,
              "stroke-width": theme.stroke.dataLine,
              "stroke-dasharray": dash,
              "stroke-linejoin": "round",
            }),
          );
        }
        if (s.marker && s.marker !== "none") {
          for (const pt of pts) {
            const mk = renderMarker(s.marker, pt.x, pt.y, 2.8, theme);
            if (mk) pNodes.push(mk);
          }
        }
      }
    });

    body.push(el("g", { class: "kc-polar-panel" }, pNodes));
  });

  if (legendPos === "bottom" && legendItems.length > 0) {
    const leg = renderLegendBox({
      items: legendItems,
      x: (W - legendMetrics.width) / 2,
      y: H - pad - chrome.bottomFooterH - legendMetrics.height - 2,
      layout: legendLayout,
      framed: spec.legend?.framed,
      voice: spec.legend?.voice,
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
