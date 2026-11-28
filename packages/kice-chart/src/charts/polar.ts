/**
 * kice-polar: Radial Axis / Polar / Radar Chart (Single or Multi-Panel Choice Grid)
 * Covers KICE reference: 방사축·극좌표 그래프 (9 refs, e.g. 2027-CSAT-hangukji-Q18-F02)
 */

import { buildKiceChromeNodes, buildKiceDocument, measureChrome } from "../core/frame";
import { computeLegendBoxLayout, measureLegendBox, type LegendBoxLayout } from "../core/legend";
import { DEFAULT_LINE_STYLES, lineDashArray, registerAxisArrowMarker, renderMarker, resolveFill, type KiceLineStyle, type KiceMarkerShape } from "../core/patterns";
import { DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { renderCircledJamo, richText, stripMarkup } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceLegendItem, KicePolarPanel, KicePolarSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export interface KicePolarSeriesLayout {
  key: string;
  pi: number;
  si: number;
  panelBadge: string;
  label: string;
  richLabel: string;
  cx: number;
  cy: number;
  shape: "circle" | "polygon";
  circleR: number;
  points: { x: number; y: number; value: number; axisLabel: string }[];
  pathD: string;
  fill: string;
  fillOpacity: number;
  lineStyle: KiceLineStyle;
  dashArray: string | undefined;
  marker: KiceMarkerShape;
  markerNodes: SvgElement[];
}

export interface KicePolarPanelLayout {
  pi: number;
  badge: string;
  cx: number;
  cy: number;
  rAxis: number;
  frameNodes: SvgElement[];
  series: KicePolarSeriesLayout[];
}

export interface KicePolarLayout {
  spec: KicePolarSpec;
  theme: KiceTheme;
  width: number;
  height: number;
  axes: string[];
  panels: KicePolarPanelLayout[];
  allSeries: KicePolarSeriesLayout[];
  legend: LegendBoxLayout | null;
  defsNodes: SvgElement[];
  headerNodes: SvgChild[];
  footerNodes: SvgChild[];
}

export function computeKicePolarLayout(spec: KicePolarSpec, defs = new DefsRegistry(), embedded = false): KicePolarLayout {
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

  const innerW = W - pad * 2 - (cols - 1) * gap;
  const slotW = innerW / cols;
  const rAxis = Math.min(slotW * 0.25, cellH * 0.29);

  const panelLayouts: KicePolarPanelLayout[] = [];
  const allSeries: KicePolarSeriesLayout[] = [];
  const cleanAxes = spec.axes.map((a) => stripMarkup(a.replace(/\n/g, " ")));

  panels.forEach((panel, pi) => {
    const col = pi % cols;
    const row = Math.floor(pi / cols);
    const ox = pad + col * (slotW + gap);
    const oy = pad + chrome.topTitleH + row * (cellH + gap);
    const cx = ox + slotW / 2;
    const cy = oy + cellH * 0.5;
    const frameNodes: SvgElement[] = [];

    if (panel.badge) {
      const badge = renderCircledJamo(panel.badge, ox + 12, oy + 16, theme.fontSize.axisLabel, theme);
      if (badge) frameNodes.push(badge);
      else frameNodes.push(richText(panel.badge, { x: ox + 12, y: oy + 16, anchor: "middle", size: theme.fontSize.axisLabel, theme }));
    }

    const rings = spec.rings ?? 0;
    for (let ri = 1; ri <= rings; ri++) {
      const rr = (rAxis * ri) / rings;
      frameNodes.push(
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

    const centerGap = spec.centerLabel ? 14 : 0;
    for (let ai = 0; ai < nAxes; ai++) {
      const angle = ((ai * 360) / nAxes - 90) * (Math.PI / 180);
      const x0 = cx + Math.cos(angle) * centerGap;
      const y0 = cy + Math.sin(angle) * centerGap;
      const x1 = cx + Math.cos(angle) * (rAxis + 8);
      const y1 = cy + Math.sin(angle) * (rAxis + 8);
      frameNodes.push(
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
        frameNodes.push(richText(spec.outerEndLabel, { x: ex, y: ey, anchor: "middle", size: theme.fontSize.tick - 2, theme }));
      }
      const labelAngle = spec.outerEndLabel && nAxes === 3 ? angle + Math.PI / nAxes : angle;
      const labelDist = spec.outerEndLabel && nAxes === 3 ? rAxis + 32 : rAxis + 22;
      const lx = cx + Math.cos(labelAngle) * labelDist;
      const ly = cy + Math.sin(labelAngle) * labelDist;
      const lines = spec.axes[ai].split("\n");
      const lh = (theme.fontSize.dataLabel - 1.5) * 1.18;
      const ly0 = ly - ((lines.length - 1) * lh) / 2;
      lines.forEach((line, li) => {
        frameNodes.push(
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
      frameNodes.push(richText(spec.centerLabel, { x: cx, y: cy, anchor: "middle", size: theme.fontSize.tick - 2, theme }));
    }

    const panelSeries: KicePolarSeriesLayout[] = panel.series.map((s, si) => {
      const lineStyle: KiceLineStyle = s.lineStyle ?? DEFAULT_LINE_STYLES[si % DEFAULT_LINE_STYLES.length];
      const dashArray = lineDashArray(lineStyle);
      const allEqual = s.values.length > 0 && s.values.every((v) => Math.abs(v - s.values[0]) < 1e-6);
      const isCircle = s.shape === "circle" || (s.shape === undefined && allEqual);
      const fill = s.fill ? resolveFill(s.fill, defs, theme, si) : "none";
      const fillOpacity = s.fillOpacity ?? 0.2;
      const marker: KiceMarkerShape = s.marker ?? "none";

      const points = s.values.slice(0, nAxes).map((v, ai) => {
        const angle = ((ai * 360) / nAxes - 90) * (Math.PI / 180);
        const rr = Math.max(2, (v / maxVal) * rAxis);
        return { x: cx + Math.cos(angle) * rr, y: cy + Math.sin(angle) * rr, value: v, axisLabel: cleanAxes[ai] ?? `축 ${ai + 1}` };
      });
      const circleR = Math.max(4, ((s.values[0] ?? 0) / maxVal) * rAxis);
      const pathD = !isCircle && points.length >= 3 ? `${points.map((p, idx) => `${idx === 0 ? "M" : "L"} ${n(p.x)} ${n(p.y)}`).join(" ")} Z` : "";

      const markerNodes: SvgElement[] = [];
      if (!isCircle && marker !== "none") {
        for (const pt of points) {
          const mk = renderMarker(marker, pt.x, pt.y, 2.8, theme);
          if (mk) markerNodes.push(mk);
        }
      }

      const item: KicePolarSeriesLayout = {
        key: `pol-${pi}-${si}`,
        pi,
        si,
        panelBadge: panel.badge ?? "",
        label: stripMarkup(s.label),
        richLabel: s.label,
        cx,
        cy,
        shape: isCircle ? "circle" : "polygon",
        circleR,
        points,
        pathD,
        fill,
        fillOpacity,
        lineStyle,
        dashArray,
        marker,
        markerNodes,
      };
      allSeries.push(item);
      return item;
    });

    panelLayouts.push({ pi, badge: panel.badge ?? "", cx, cy, rAxis, frameNodes, series: panelSeries });
  });

  let legend: LegendBoxLayout | null = null;
  if (legendPos !== "none" && legendItems.length > 0) {
    const lx = legendPos === "top-right" ? W - pad - legendMetrics.width - 4 : (W - legendMetrics.width) / 2;
    const ly = legendPos === "top-right" ? pad + chrome.topTitleH + 4 : H - pad - chrome.bottomFooterH - legendMetrics.height - 2;
    legend = computeLegendBoxLayout({
      items: legendItems,
      x: lx,
      y: ly,
      layout: legendLayout,
      framed: spec.legend?.framed,
      voice: spec.legend?.voice,
      theme,
      defs,
    });
  }

  const { header: headerNodes, footer: footerNodes } = buildKiceChromeNodes({ width: W, height: H, spec, theme, embedded });
  const defsNodes = (defs.toElement()?.children ?? []) as SvgElement[];

  return {
    spec,
    theme,
    width: W,
    height: H,
    axes: cleanAxes,
    panels: panelLayouts,
    allSeries,
    legend,
    defsNodes,
    headerNodes,
    footerNodes,
  };
}

export function renderKicePolar(spec: KicePolarSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const layout = computeKicePolarLayout(spec, defs, embedded);
  const body: SvgChild[] = layout.panels.map((panel) => {
    const pNodes: SvgElement[] = [...panel.frameNodes];
    for (const s of panel.series) {
      if (s.shape === "circle") {
        pNodes.push(
          el("circle", {
            cx: s.cx,
            cy: s.cy,
            r: s.circleR,
            fill: s.fill,
            "fill-opacity": s.fill !== "none" ? s.fillOpacity : undefined,
            stroke: layout.theme.ink,
            "stroke-width": layout.theme.stroke.dataLine,
            "stroke-dasharray": s.dashArray,
          }),
        );
      } else if (s.pathD) {
        pNodes.push(
          el("path", {
            d: s.pathD,
            fill: s.fill,
            "fill-opacity": s.fill !== "none" ? s.fillOpacity : undefined,
            stroke: layout.theme.ink,
            "stroke-width": layout.theme.stroke.dataLine,
            "stroke-dasharray": s.dashArray,
            "stroke-linejoin": "round",
          }),
        );
      }
      pNodes.push(...s.markerNodes);
    }
    return el("g", { class: "kc-polar-panel" }, pNodes);
  });

  if (layout.legend) {
    const children: SvgElement[] = [];
    if (layout.legend.frameNode) children.push(layout.legend.frameNode);
    for (const item of layout.legend.items) children.push(...item.nodes);
    body.push(el("g", { class: "kc-legend" }, children));
  }

  return {
    node: buildKiceDocument({ width: layout.width, height: layout.height, spec, theme: layout.theme, defs, body, embedded }),
    width: layout.width,
    height: layout.height,
  };
}
