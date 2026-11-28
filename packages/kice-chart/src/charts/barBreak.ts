import type { PlotRect } from "../core/frame";
import { scaleLinear, type LinearScale } from "../core/scale";
import { el, n, type SvgElement } from "../core/svg";
import type { KiceTheme } from "../core/theme";
import type { KiceBarValueBreak } from "../spec/types";

/** The same piecewise transform drives the marks, annotations and ticks. The
 * middle interval occupies only the paper ribbon, not a proportional length. */
export function brokenBarScale(base: LinearScale, cut?: KiceBarValueBreak): LinearScale {
  if (!cut) return base;
  const min = Math.min(...base.domain), max = Math.max(...base.domain);
  const [lo, hi] = cut.domain;
  if (!(min < lo && lo < hi && hi < max && cut.at > 0 && cut.at < 1)) return base;
  const start = base(min), end = base(max);
  const direction = Math.sign(end - start);
  const gap = Math.min(cut.gap ?? 4, Math.abs(end - start) * Math.min(cut.at, 1 - cut.at));
  const middle = start + (end - start) * cut.at;
  const a = middle - direction * gap / 2, b = middle + direction * gap / 2;
  const lower = scaleLinear([min, lo], [start, a]);
  const omitted = scaleLinear([lo, hi], [a, b]);
  const upper = scaleLinear([hi, max], [b, end]);
  const map = (v: number) => (v <= lo ? lower : v >= hi ? upper : omitted)(v);
  return Object.assign(map, {
    domain: base.domain,
    range: base.range,
    ticks: (count?: number) => base.ticks(count).filter((v) => v <= lo || v >= hi),
    invert: (px: number) => ((px - a) * direction <= 0 ? lower : (px - b) * direction >= 0 ? upper : omitted).invert(px),
  });
}

/** Draw a paper-filled double wave. Optional intervals bound the ink to the
 * spines and crossed marks rather than painting through empty plot space. */
export function renderBarBreak(cut: KiceBarValueBreak, scale: LinearScale, plot: PlotRect, horizontal: boolean, theme: KiceTheme,
  intervals?: [number, number][]): SvgElement {
  const mid = (scale(cut.domain[0]) + scale(cut.domain[1])) / 2;
  const gap = Math.abs(scale(cut.domain[0]) - scale(cut.domain[1]));
  const start = (horizontal ? plot.y : plot.x) - theme.stroke.frame / 2;
  const span = (horizontal ? plot.h : plot.w) + theme.stroke.frame;
  return el("g", { class: "kc-bar-value-break" }, (intervals ?? [[start, start + span]]).flatMap(([a, b]) =>
    waveRibbon(a, b - a, mid, gap, cut, horizontal, theme)));
}

function waveRibbon(start: number, span: number, mid: number, gap: number, cut: KiceBarValueBreak, horizontal: boolean, theme: KiceTheme) {
  const halfWaves = Math.min(512, Math.max(2, Math.round(2 * span / (cut.waveLength ?? 32))));
  const step = span / halfWaves;
  const point = (u: number, v: number) => horizontal ? `${n(v)},${n(u)}` : `${n(u)},${n(v)}`;
  const wave = (v: number, back = false) => Array.from({ length: halfWaves }, (_, j) => {
    const i = back ? halfWaves - 1 - j : j;
    const control = point(start + (i + 0.5) * step, v + (i % 2 ? -2 : 2) * (cut.amplitude ?? 2));
    return `Q${control} ${point(start + (back ? i : i + 1) * step, v)}`;
  }).join("");
  const v1 = mid - gap / 2, v2 = mid + gap / 2;
  const d1 = `M${point(start, v1)}${wave(v1)}`;
  const d2 = `M${point(start + span, v2)}${wave(v2, true)}`;
  return [
    el("path", { d: `${d1}L${d2.slice(1)}Z`, fill: theme.paper }),
    el("path", { d: d1 + d2, fill: "none", stroke: theme.ink, "stroke-width": theme.stroke.tick }),
  ];
}
