/**
 * kice-ternary: 3-Indicator Comparison Diagram
 * - mode "cube": 3D oblique 3-axis coordinate cube with shaded spheres (e.g. 2023-JUN-hangukji-Q02-F01)
 * - mode "triangle": Equilateral ternary composition triangle (3-part % composition)
 * Covers KICE reference: 입체 좌표·세 지표 비교 (4 refs)
 */

import { buildKiceDocument, measureChrome } from "../core/frame";
import { registerAxisArrowMarker } from "../core/patterns";
import { DefsRegistry, el, n, type SvgChild, type SvgElement } from "../core/svg";
import { richText } from "../core/text";
import { resolveKiceTheme } from "../core/theme";
import type { KiceTernarySpec } from "../spec/types";
import type { RenderChartResult } from "./combo";

export function renderKiceTernary(spec: KiceTernarySpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const theme = resolveKiceTheme(spec.theme);
  const pad = spec.padding ?? 8;
  const chrome = measureChrome(spec, theme);
  const mode = spec.mode ?? "cube";
  const W = spec.width ?? 400;
  const H = spec.height ?? Math.round(280 + chrome.topTitleH + chrome.bottomFooterH);
  const body: SvgChild[] = [];

  // Radial 3D sphere gradient (grayscale, pure SVG print)
  const sphereGradId = defs.add(
    "sphere-grad",
    el(
      "radialGradient",
      { cx: "35%", cy: "32%", r: "65%" },
      el("stop", { offset: "0%", "stop-color": "#F5F5F5" }),
      el("stop", { offset: "55%", "stop-color": "#9E9E9E" }),
      el("stop", { offset: "100%", "stop-color": "#454545" }),
    ),
  );

  if (mode === "triangle") {
    const topY = pad + chrome.topTitleH + 28;
    const botY = H - pad - chrome.bottomFooterH - 28;
    const triH = Math.max(100, botY - topY);
    const side = triH / (Math.sqrt(3) / 2);
    const cx = W / 2;
    const vTop = { x: cx, y: topY };
    const vLeft = { x: cx - side / 2, y: topY + triH };
    const vRight = { x: cx + side / 2, y: topY + triH };

    // Grid lines at 20% intervals
    const gridNodes: SvgElement[] = [];
    for (let k = 1; k < 5; k++) {
      const t = k / 5;
      const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, u: number) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
      const p1 = lerp(vLeft, vTop, t);
      const p2 = lerp(vRight, vTop, t);
      const p3 = lerp(vLeft, vRight, t);
      const p4 = lerp(vTop, vRight, t);
      const p5 = lerp(vRight, vLeft, t);
      const p6 = lerp(vTop, vLeft, t);
      for (const [a, b] of [[p1, p2], [p3, p4], [p5, p6]]) {
        gridNodes.push(el("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: theme.grid, "stroke-width": theme.stroke.grid, "stroke-dasharray": theme.gridDash }));
      }
    }
    body.push(el("g", { class: "kc-ternary-grid" }, gridNodes));
    body.push(
      el("polygon", {
        points: `${n(vTop.x)},${n(vTop.y)} ${n(vLeft.x)},${n(vLeft.y)} ${n(vRight.x)},${n(vRight.y)}`,
        fill: "none",
        stroke: theme.ink,
        "stroke-width": theme.stroke.frame,
      }),
      richText(spec.axes[0], { x: vTop.x, y: vTop.y - 14, anchor: "middle", size: theme.fontSize.axisLabel, voice: "gothic", theme }),
      richText(spec.axes[1], { x: vLeft.x - 8, y: vLeft.y + 15, anchor: "middle", size: theme.fontSize.axisLabel, voice: "gothic", theme }),
      richText(spec.axes[2], { x: vRight.x + 8, y: vRight.y + 15, anchor: "middle", size: theme.fontSize.axisLabel, voice: "gothic", theme }),
    );

    const ptNodes: SvgElement[] = [];
    for (const pt of spec.points) {
      const [a, b, c] = pt.coords;
      const sum = a + b + c || 1;
      const px = (a * vTop.x + b * vLeft.x + c * vRight.x) / sum;
      const py = (a * vTop.y + b * vLeft.y + c * vRight.y) / sum;
      ptNodes.push(el("circle", { cx: px, cy: py, r: 4, fill: theme.ink }));
      const [dx, dy] = pt.labelOffset ?? [8, -6];
      ptNodes.push(richText(pt.label, { x: px + dx, y: py + dy, anchor: dx >= 0 ? "start" : "end", size: theme.fontSize.dataLabel, theme, halo: true }));
    }
    body.push(el("g", { class: "kc-ternary-points" }, ptNodes));

    return {
      node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
      width: W,
      height: H,
    };
  }

  // Mode "cube": Oblique 3D axes (x = right, y = up, z = front-down-left at 225°)
  const ox = W * 0.37;
  const oy = pad + chrome.topTitleH + (H - pad * 2 - chrome.topTitleH - chrome.bottomFooterH) * 0.62;
  const unitX = Math.min(W * 0.25, 96);
  const unitY = Math.min((H - chrome.bottomFooterH) * 0.34, 90);
  const unitZ = unitX * 0.62;
  const zCos = Math.cos((222 * Math.PI) / 180);
  const zSin = Math.sin((222 * Math.PI) / 180);

  const project = (x: number, y: number, z: number) => ({
    x: ox + x * unitX + z * unitZ * zCos,
    y: oy - y * unitY - z * unitZ * zSin,
  });

  const arrowId = registerAxisArrowMarker(defs, theme);

  // Wireframe cube edges (guide box 0..1)
  if (spec.showGuideBox !== false) {
    const c = (x: number, y: number, z: number) => project(x, y, z);
    const edges: [[number, number, number], [number, number, number]][] = [
      [[0, 0, 1], [1, 0, 1]],
      [[1, 0, 1], [1, 0, 0]],
      [[0, 1, 0], [1, 1, 0]],
      [[0, 1, 0], [0, 1, 1]],
      [[0, 1, 1], [1, 1, 1]],
      [[1, 1, 1], [1, 1, 0]],
      [[0, 0, 1], [0, 1, 1]],
      [[1, 0, 1], [1, 1, 1]],
      [[1, 0, 0], [1, 1, 0]],
    ];
    body.push(
      el(
        "g",
        { class: "kc-cube-guides" },
        edges.map(([a, b]) => {
          const p0 = c(...a);
          const p1 = c(...b);
          return el("line", { x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y, stroke: theme.ink, "stroke-width": 0.72 });
        }),
      ),
    );
  }

  // Three main coordinate axes with arrowheads
  const axRight = project(1.58, 0, 0);
  const axUp = project(0, 1.56, 0);
  const axFront = project(0, 0, 1.82);

  body.push(
    el(
      "g",
      { class: "kc-cube-axes" },
      el("line", { x1: ox, y1: oy, x2: axRight.x, y2: axRight.y, stroke: theme.ink, "stroke-width": 1.15, "marker-end": `url(#${arrowId})` }),
      el("line", { x1: ox, y1: oy, x2: axUp.x, y2: axUp.y, stroke: theme.ink, "stroke-width": 1.15, "marker-end": `url(#${arrowId})` }),
      el("line", { x1: ox, y1: oy, x2: axFront.x, y2: axFront.y, stroke: theme.ink, "stroke-width": 1.15, "marker-end": `url(#${arrowId})` }),
    ),
  );

  // Origin (저) and high (고) + axis titles
  const high = spec.highLabel ?? "(고)";
  body.push(
    richText(spec.originLabel ?? "(저)", { x: ox - 16, y: oy - 4, anchor: "middle", size: theme.fontSize.tick - 1, theme }),
    richText(high, { x: axUp.x + 18, y: axUp.y + 12, anchor: "middle", size: theme.fontSize.tick - 1, theme }),
    richText(high, { x: axRight.x - 16, y: axRight.y + 16, anchor: "middle", size: theme.fontSize.tick - 1, theme }),
    richText(high, { x: axFront.x - 16, y: axFront.y - 10, anchor: "middle", size: theme.fontSize.tick - 1, theme }),
    // Axis names: [right, up, front]
    richText(spec.axes[0], { x: axRight.x + 8, y: axRight.y, anchor: "start", size: theme.fontSize.axisLabel, voice: "gothic", theme }),
    richText(spec.axes[1], { x: axUp.x, y: axUp.y - 14, anchor: "middle", size: theme.fontSize.axisLabel, voice: "gothic", theme }),
    richText(spec.axes[2], { x: axFront.x, y: axFront.y + 16, anchor: "middle", size: theme.fontSize.axisLabel, voice: "gothic", theme }),
  );

  // Shaded 3D sphere points
  const ptNodes: SvgElement[] = [];
  for (const pt of spec.points) {
    const p = project(...pt.coords);
    ptNodes.push(
      el("circle", { cx: p.x, cy: p.y, r: 5.5, fill: `url(#${sphereGradId})`, stroke: theme.ink, "stroke-width": 0.75 }),
    );
    const [dx, dy] = pt.labelOffset ?? [0, pt.coords[1] > 0.5 ? -14 : 16];
    ptNodes.push(
      richText(pt.label, {
        x: p.x + dx,
        y: p.y + dy,
        anchor: "middle",
        size: theme.fontSize.dataLabel,
        theme,
      }),
    );
  }
  body.push(el("g", { class: "kc-cube-points" }, ptNodes));

  return {
    node: buildKiceDocument({ width: W, height: H, spec, theme, defs, body, embedded }),
    width: W,
    height: H,
  };
}
