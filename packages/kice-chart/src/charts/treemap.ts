/**
 * kice-treemap: Proportional Area Subdivision Chart (Zero-Dep Squarified Treemap)
 * Covers KICE reference: 비례 면적 분할도 (2 refs, e.g. 2024-CSAT-segyeji-Q18-F01)
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { resolveFill } from "../core/patterns";
import { crisp, DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import { measureText, richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceTreemapItem, KiceTreemapPanel, KiceTreemapSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  item: KiceTreemapItem;
}

/** Zero-dependency Bruls-Huizing-van Wijk squarified treemap layout */
function squarify(items: readonly KiceTreemapItem[], x0: number, y0: number, w0: number, h0: number): Rect[] {
  const valid = items.filter((it) => it.value > 0);
  const total = valid.reduce((a, b) => a + b.value, 0);
  if (valid.length === 0 || total <= 0) return [];

  const areaScale = (w0 * h0) / total;
  const scaled = valid.map((item) => ({ item, area: item.value * areaScale }));
  const out: Rect[] = [];

  let x = x0;
  let y = y0;
  let w = w0;
  let h = h0;

  const worst = (row: { area: number }[], side: number) => {
    const s = row.reduce((a, b) => a + b.area, 0);
    if (s <= 0 || side <= 0) return Infinity;
    let mx = 0;
    for (const r of row) {
      const a = r.area;
      if (a <= 0) continue;
      mx = Math.max(mx, (side * side * a) / (s * s), (s * s) / (side * side * a));
    }
    return mx;
  };

  let idx = 0;
  while (idx < scaled.length) {
    const side = Math.min(w, h);
    const row: { item: KiceTreemapItem; area: number }[] = [scaled[idx++]];
    while (idx < scaled.length) {
      const next = [...row, scaled[idx]];
      if (worst(next, side) <= worst(row, side)) {
        row.push(scaled[idx++]);
      } else {
        break;
      }
    }
    const rowSum = row.reduce((a, b) => a + b.area, 0);
    if (w >= h) {
      const rw = h > 0 ? rowSum / h : 0;
      let cy = y;
      for (const r of row) {
        const rh = rw > 0 ? r.area / rw : 0;
        out.push({ x, y: cy, w: rw, h: rh, item: r.item });
        cy += rh;
      }
      x += rw;
      w = Math.max(0, w - rw);
    } else {
      const rh = w > 0 ? rowSum / w : 0;
      let cx = x;
      for (const r of row) {
        const rw = rh > 0 ? r.area / rh : 0;
        out.push({ x: cx, y, w: rw, h: rh, item: r.item });
        cx += rw;
      }
      y += rh;
      h = Math.max(0, h - rh);
    }
  }
  return out;
}

export function renderKiceTreemap(spec: KiceTreemapSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);
  const panels: KiceTreemapPanel[] = spec.panels && spec.panels.length > 0 ? spec.panels : [{ items: spec.items ?? [] }];
  const nPanels = panels.length;
  const gap = spec.gap ?? 14;
  const hasPanelTitle = panels.some((p) => Boolean(p.title));
  const titleH = hasPanelTitle ? 24 : 0;

  const boxSize = nPanels === 1 ? 230 : 196;
  const W = spec.width ?? pad * 2 + nPanels * boxSize + (nPanels - 1) * gap;
  const innerW = W - pad * 2 - (nPanels - 1) * gap;
  const panelW = innerW / nPanels;
  const panelH = spec.height ? Math.max(90, spec.height - pad * 2 - chrome.topTitleH - titleH - chrome.bottomFooterH) : panelW;
  const H = spec.height ?? Math.round(pad * 2 + chrome.topTitleH + titleH + panelH + chrome.bottomFooterH);
  const boxY = pad + chrome.topTitleH + titleH;

  const body: SvgChild[] = [];

  panels.forEach((panel, pi) => {
    const px = pad + pi * (panelW + gap);
    const rects = squarify(panel.items, px, boxY, panelW, panelH);
    const nodes: SvgElement[] = [];

    if (panel.title) {
      nodes.push(
        richText(panel.title, {
          x: px + panelW / 2,
          y: boxY - 13,
          anchor: "middle",
          size: theme.fontSize.title,
          voice: "serif",
          theme,
        }),
      );
    }

    rects.forEach((r, ri) => {
      const isOther = r.item.label === "기타";
      const fill = resolveFill(r.item.fill ?? (isOther ? "solid-white" : "solid-light"), defs, theme, ri);
      nodes.push(
        el("rect", {
          x: crisp(r.x),
          y: crisp(r.y),
          width: Math.max(0.5, r.w),
          height: Math.max(0.5, r.h),
          fill,
          stroke: theme.ink,
          "stroke-width": theme.stroke.barOutline,
        }),
      );

      // Fit centered label (support explicit \n or wrap long Korean country name if narrow)
      let fs = Math.min(theme.fontSize.dataLabel - 1, Math.max(9.5, Math.min(r.w * 0.3, r.h * 0.44)));
      let lines = r.item.label.split("\n");
      if (lines.length === 1 && measureText(r.item.label, fs) > r.w - 8 && r.item.label.length >= 4 && r.h >= fs * 2.2) {
        const mid = Math.ceil(r.item.label.length / 2);
        lines = [r.item.label.slice(0, mid), r.item.label.slice(mid)];
      }
      const maxLineW = Math.max(...lines.map((l) => measureText(l, fs)), 1);
      if (maxLineW > r.w - 8) {
        fs = Math.max(8.5, fs * ((r.w - 8) / maxLineW));
      }
      if (r.w >= 16 && r.h >= 12) {
        const lh = fs * 1.18;
        const y0 = r.y + r.h / 2 - ((lines.length - 1) * lh) / 2;
        lines.forEach((line, li) => {
          nodes.push(
            richText(line, {
              x: r.x + r.w / 2,
              y: y0 + li * lh,
              anchor: "middle",
              size: fs,
              voice: "gothic",
              theme,
            }),
          );
        });
      }
    });

    // Outer panel crisp border
    nodes.push(
      el("rect", {
        x: crisp(px),
        y: crisp(boxY),
        width: Math.round(panelW),
        height: Math.round(panelH),
        fill: "none",
        stroke: theme.ink,
        "stroke-width": theme.stroke.frame,
      }),
    );

    body.push(el("g", { class: "kc-treemap-panel" }, nodes));
  });

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
