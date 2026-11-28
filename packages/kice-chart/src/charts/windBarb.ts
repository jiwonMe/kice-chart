/**
 * kice-wind-barb: Meteorological Wind Direction & Speed Observation Cards (WMO/KMA Wind Barbs)
 * Covers KICE reference: 풍향·풍속 관측 시계열 (9 refs, e.g. 2023-JUN-earth1-Q08-F02)
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { crisp, DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { richText } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceWindBarbSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

/**
 * Draw a standard WMO/KMA meteorological wind barb centered at station (cx, cy).
 * `directionDeg`: meteorological wind direction (0 = from North, 90 = from East, 180 = from South, 270 = from West).
 * Northern Hemisphere convention: barbs project clockwise (to the right looking toward the station).
 */
export function renderWindBarbGlyph(opts: {
  cx: number;
  cy: number;
  directionDeg: number;
  speed: number;
  speedUnit: "m/s" | "kt";
  cloudCover: number;
  shaftLen: number;
  stationR: number;
  theme: KiceTheme;
}): SvgElement {
  const { cx, cy, directionDeg, speed, speedUnit, cloudCover, shaftLen, stationR, theme } = opts;
  const children: SvgElement[] = [];

  // Meteorological angle: 0° = up (North), 90° = right (East), 180° = down (South), 270° = left (West)
  const rad = ((directionDeg - 90) * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  // Perpendicular vector pointing to the Northern-Hemisphere barb side (clockwise from outward shaft)
  const px = -uy;
  const py = ux;

  // Convert speed into flags (50kt / 25 m/s), long barbs (10kt / 5 m/s), short barbs (5kt / 2.5 m/s)
  const unitStep = speedUnit === "kt" ? 5 : 2.5;
  let units = Math.round(Math.max(0, speed) / unitStep);
  const flags = Math.floor(units / 10);
  units %= 10;
  const longs = Math.floor(units / 2);
  const shorts = units % 2;

  const endX = cx + ux * shaftLen;
  const endY = cy + uy * shaftLen;

  if (speed > 0.2) {
    children.push(
      el("line", {
        x1: cx + ux * stationR,
        y1: cy + uy * stationR,
        x2: endX,
        y2: endY,
        stroke: theme.ink,
        "stroke-width": 1.2,
        "stroke-linecap": "round",
      }),
    );

    const barbLen = shaftLen * 0.36;
    const barbSpacing = shaftLen * 0.14;
    const slant = 0.28; // Slight outward tilt matching KMA meteorological symbols
    let cursor = shaftLen;

    // Flags (filled triangles)
    for (let i = 0; i < flags; i++) {
      const b0x = cx + ux * cursor;
      const b0y = cy + uy * cursor;
      const b1x = cx + ux * (cursor - barbSpacing * 1.4);
      const b1y = cy + uy * (cursor - barbSpacing * 1.4);
      const tipX = b0x + px * barbLen + ux * barbLen * slant;
      const tipY = b0y + py * barbLen + uy * barbLen * slant;
      children.push(
        el("path", {
          d: `M ${n(b0x)} ${n(b0y)} L ${n(tipX)} ${n(tipY)} L ${n(b1x)} ${n(b1y)} Z`,
          fill: theme.ink,
        }),
      );
      cursor -= barbSpacing * 1.8;
    }

    // Long barbs
    for (let i = 0; i < longs; i++) {
      const bx = cx + ux * cursor;
      const by = cy + uy * cursor;
      const tipX = bx + px * barbLen + ux * barbLen * slant;
      const tipY = by + py * barbLen + uy * barbLen * slant;
      children.push(
        el("line", {
          x1: bx,
          y1: by,
          x2: tipX,
          y2: tipY,
          stroke: theme.ink,
          "stroke-width": 1.15,
          "stroke-linecap": "round",
        }),
      );
      cursor -= barbSpacing;
    }

    // Short barb (if only a short barb exists, offset slightly inward from tip per WMO spec)
    if (shorts > 0) {
      if (flags === 0 && longs === 0) cursor -= barbSpacing * 0.9;
      const bx = cx + ux * cursor;
      const by = cy + uy * cursor;
      const tipX = bx + px * (barbLen * 0.56) + ux * (barbLen * 0.56 * slant);
      const tipY = by + py * (barbLen * 0.56) + uy * (barbLen * 0.56 * slant);
      children.push(
        el("line", {
          x1: bx,
          y1: by,
          x2: tipX,
          y2: tipY,
          stroke: theme.ink,
          "stroke-width": 1.15,
          "stroke-linecap": "round",
        }),
      );
    }
  }

  // Station circle (cloud cover)
  const fill = cloudCover >= 0.85 ? theme.ink : theme.paper;
  children.push(el("circle", { cx, cy, r: stationR, fill, stroke: theme.ink, "stroke-width": 1.2 }));
  if (cloudCover > 0.15 && cloudCover < 0.85) {
    // Half-filled semicircle for partly cloudy
    children.push(
      el("path", {
        d: `M ${n(cx)} ${n(cy - stationR)} A ${n(stationR)} ${n(stationR)} 0 0 1 ${n(cx)} ${n(cy + stationR)} Z`,
        fill: theme.ink,
      }),
    );
  }

  return el("g", { class: "kc-wind-barb-glyph" }, children);
}

/** Small KICE corner compass-north cross mark (`4`-like north symbol in bottom-right corner box) */
function renderCornerCompassBox(x: number, y: number, size: number, theme: KiceTheme): SvgElement {
  const cx = x + size / 2;
  const cy = y + size / 2;
  return el(
    "g",
    { class: "kc-compass-box" },
    el("rect", { x: crisp(x), y: crisp(y), width: size, height: size, fill: theme.paper, stroke: theme.ink, "stroke-width": 0.75 }),
    el("line", { x1: crisp(cx + 1.5), y1: y + 3.5, x2: crisp(cx + 1.5), y2: y + size - 3, stroke: theme.ink, "stroke-width": 0.75 }),
    el("line", { x1: x + 3.5, y1: crisp(cy + 1.5), x2: x + size - 3.5, y2: crisp(cy + 1.5), stroke: theme.ink, "stroke-width": 0.75 }),
    el("path", { d: `M ${n(cx + 1.5)} ${n(y + 3.5)} L ${n(x + 4.5)} ${n(cy + 1.5)}`, fill: "none", stroke: theme.ink, "stroke-width": 0.75 }),
  );
}

export function renderKiceWindBarb(spec: KiceWindBarbSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);
  const count = Math.max(1, spec.observations.length);
  const gap = 14;
  const boxW = 104;
  const boxH = 92;
  const timeH = 22;

  const W = spec.width ?? pad * 2 + count * boxW + (count - 1) * gap;
  const H = spec.height ?? Math.round(pad * 2 + chrome.topTitleH + timeH + boxH + chrome.bottomFooterH);
  const innerW = W - pad * 2 - (count - 1) * gap;
  const cardW = innerW / count;
  const cardH = Math.max(70, H - pad * 2 - chrome.topTitleH - timeH - chrome.bottomFooterH);
  const cardY = pad + chrome.topTitleH + timeH;
  const speedUnit = spec.speedUnit ?? "m/s";

  const body: SvgChild[] = [];
  spec.observations.forEach((obs, i) => {
    const x = pad + i * (cardW + gap);
    const rad = ((obs.directionDeg - 90) * Math.PI) / 180;
    const shaftLen = Math.min(cardW, cardH) * 0.44;
    // Offset station slightly opposite to shaft direction so the barb stays centered visually inside the card
    const cx = x + cardW / 2 - Math.cos(rad) * shaftLen * 0.36;
    const cy = cardY + cardH / 2 - Math.sin(rad) * shaftLen * 0.36;

    const nodes: SvgElement[] = [
      richText(obs.time, {
        x: x + cardW / 2,
        y: cardY - 12,
        anchor: "middle",
        size: theme.fontSize.title - 0.5,
        theme,
      }),
      el("rect", {
        x: crisp(x),
        y: crisp(cardY),
        width: Math.round(cardW),
        height: Math.round(cardH),
        fill: theme.paper,
        stroke: theme.ink,
        "stroke-width": theme.stroke.frame,
      }),
      renderWindBarbGlyph({
        cx,
        cy,
        directionDeg: obs.directionDeg,
        speed: obs.speed,
        speedUnit,
        cloudCover: obs.cloudCover ?? 1,
        shaftLen,
        stationR: 7.5,
        theme,
      }),
    ];

    if (obs.compass !== false) {
      const cbSize = 20;
      nodes.push(renderCornerCompassBox(Math.round(x) + Math.round(cardW) - cbSize, Math.round(cardY) + Math.round(cardH) - cbSize, cbSize, theme));
    }

    body.push(el("g", { class: "kc-wind-card" }, nodes));
  });

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
