import { el, n, type SvgElement } from "../../core/svg";
import { extractTex, renderMath } from "../../core/math";
import { renderCircledJamo, richText } from "../../core/text";
import type { KiceFontVoice, KiceTheme } from "../../core/theme";
import type { KicePieSlice } from "../../spec/types";
import { polar } from "./geometry";

/** Center a stack of text/math lines as one block, using the math renderer's actual box. */
export function labelBlock(text: string, x: number, y: number, size: number, theme: KiceTheme,
  voice?: KiceFontVoice, anchor: "start" | "middle" | "end" = "middle", color = theme.ink, halo = false): SvgElement[] {
  if (!text) return [];
  const lines = text.split("\n").map(line => {
    const tex = extractTex(line);
    const math = tex && renderMath(tex.tex, { display: true, fontSize: size, theme, color, voice });
    return { line, math, h: math ? math.height : size };
  });
  const gap = size * 0.1;
  let top = y - (lines.reduce((a, l) => a + l.h, 0) + (lines.length - 1) * gap) / 2;
  return lines.map(({ line, math, h }) => {
    const cy = top + h / 2;
    const result = math
      ? el("g", { transform: `translate(${n(x - (anchor === "end" ? math.width : anchor === "middle" ? math.width / 2 : 0))} ${n(top)})` }, math.node)
      : (anchor === "middle" && renderCircledJamo(line, x, cy, size, theme, halo)) || richText(line, { x, y: cy, size, theme, voice, anchor, fill: color, halo });
    top += h + gap;
    return result;
  });
}

export function sliceLabel(slice: KicePieSlice, text: string, x: number, y: number, rIn: number, rOut: number,
  mid: number, outside: boolean, theme: KiceTheme, outer: boolean, fill: string, voice?: KiceFontVoice): SvgElement[] {
  if (!text) return [];
  const near = polar(x, y, rOut - 4, mid), far = polar(x, y, rOut + 14, mid);
  const right = far.x >= x;
  const inside = polar(x, y, rIn ? (rIn + rOut) / 2 : rOut * 0.56, mid);
  const pos = slice.labelAt ? { x: x + slice.labelAt[0], y: y + slice.labelAt[1] } : outside ? { x: far.x + (right ? 4 : -4), y: far.y } : inside;
  const points = slice.leader?.map(([dx, dy]) => ({ x: x + dx, y: y + dy })) ?? (outside ? [near, far] : []);
  const nodes = points.length > 1 ? [el("polyline", { points: points.map(p => `${n(p.x)},${n(p.y)}`).join(" "), fill: "none", stroke: theme.ink, "stroke-width": theme.stroke.leader })] : [];
  return nodes.concat(labelBlock(text, pos.x, pos.y, theme.fontSize.dataLabel, theme, slice.labelVoice ?? voice ?? (outer ? "gothic" : theme.defaultVoice),
    slice.anchor ?? (outside ? right ? "start" : "end" : "middle"), slice.labelColor, slice.halo ?? (!outside && !outer && fill !== theme.fills.white && fill !== theme.fills.light)));
}
