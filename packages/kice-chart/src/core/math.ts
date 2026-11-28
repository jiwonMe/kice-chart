/**
 * Pluggable TeX/LaTeX math rendering engine for kice-chart.
 *
 * Zero runtime dependencies by default (uses a clean built-in SVG TeX fallback for
 * fractions, subscripts/superscripts, Greek symbols, and Korean `\text{...}` runs).
 * Plug in MathJax or KaTeX with one line via `createMathJaxRenderer` / `createKatexRenderer`,
 * or provide any custom `KiceMathRenderer` in `RenderKiceOptions` or `KiceTheme`.
 */

import { el, escXml, n, rawSvg, type SvgElement } from "./svg";
import { measureText, renderMathFraction, richText } from "./text";
import type { KiceFontVoice, KiceTheme } from "./theme";

export interface KiceMathRenderContext {
  /** Target font size in px */
  fontSize: number;
  /** Ink color (defaults to `theme.ink`) */
  color: string;
  /** Display mode (`$$...$$` or standalone axis expressions) */
  display: boolean;
  /** Korean font voice for `\text{...}` runs */
  voice?: KiceFontVoice;
  /** Active KICE theme */
  theme: KiceTheme;
}

export interface KiceMathBox {
  /** SVG element whose local origin `(0, 0)` is the top-left corner of `[0..width, 0..height]` */
  node?: SvgElement;
  /** Pre-rendered SVG/XML markup (e.g. MathJax `<svg>` or KaTeX `<foreignObject>`) */
  svg?: string;
  /** Rendered width in px */
  width: number;
  /** Rendered height in px */
  height: number;
  /** Distance from top to optical baseline in px (defaults to `height / 2`) */
  baseline?: number;
}

export interface KiceResolvedMath {
  node: SvgElement;
  width: number;
  height: number;
  baseline: number;
}

/**
 * Custom or third-party math renderer hook (MathJax, KaTeX, or custom vector renderer).
 * Return `null` or `undefined` to fall back to the built-in zero-dependency TeX renderer.
 */
export type KiceMathRenderer = (tex: string, ctx: KiceMathRenderContext) => KiceMathBox | null | undefined;

/** Extract TeX source from `$...$` (inline) or `$$...$$` (display) delimited strings. */
export function extractTex(input: string): { tex: string; display: boolean } | null {
  const s = input.trim();
  if (s.length > 4 && s.startsWith("$$") && s.endsWith("$$")) {
    const inner = s.slice(2, -2).trim();
    return inner ? { tex: inner, display: true } : null;
  }
  if (s.length > 2 && s.startsWith("$") && s.endsWith("$")) {
    const inner = s.slice(1, -1).trim();
    // Avoid matching currency ranges like "$10 to $20"
    if (!inner || /(?:^|[^\\])\$/.test(inner)) return null;
    return { tex: inner, display: false };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Built-in lightweight TeX parser & zero-dependency SVG fallback
// ---------------------------------------------------------------------------

const TEX_SYMBOLS: Record<string, string> = {
  alpha: "*α*",
  beta: "*β*",
  gamma: "*γ*",
  delta: "*δ*",
  epsilon: "*ε*",
  varepsilon: "*ε*",
  theta: "*θ*",
  lambda: "*λ*",
  mu: "*μ*",
  nu: "*ν*",
  pi: "*π*",
  rho: "*ρ*",
  sigma: "*σ*",
  tau: "*τ*",
  phi: "*φ*",
  chi: "*χ*",
  psi: "*ψ*",
  omega: "*ω*",
  Gamma: "Γ",
  Delta: "Δ",
  Theta: "Θ",
  Lambda: "Λ",
  Pi: "Π",
  Sigma: "Σ",
  Phi: "Φ",
  Psi: "Ψ",
  Omega: "Ω",
  times: "×",
  cdot: "·",
  pm: "±",
  mp: "∓",
  circ: "°",
  deg: "°",
  mid: "∣",
  vert: "∣",
  lvert: "∣",
  rvert: "∣",
  ast: "∗",
  star: "∗",
  leq: "≤",
  le: "≤",
  geq: "≥",
  ge: "≥",
  neq: "≠",
  ne: "≠",
  approx: "≈",
  infty: "∞",
  to: "→",
  rightarrow: "→",
  leftarrow: "←",
  ",": " ",
  ";": " ",
  ":": " ",
  " ": " ",
  "!": "",
};

/** Read a `{...}` braced group starting at `start`, handling nested braces. */
function readBraced(src: string, start: number): { content: string; end: number } | null {
  let i = start;
  while (i < src.length && src[i] === " ") i++;
  if (src[i] !== "{") return null;
  let depth = 0;
  const from = i + 1;
  for (; i < src.length; i++) {
    if (src[i] === "\\" && i + 1 < src.length) {
      i++;
      continue;
    }
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return { content: src.slice(from, i), end: i + 1 };
    }
  }
  return null;
}

/** Read one TeX argument: either `{...}`, a `\cmd`, or a single character. */
function readArg(src: string, start: number): { content: string; end: number } | null {
  let i = start;
  while (i < src.length && src[i] === " ") i++;
  if (i >= src.length) return null;
  if (src[i] === "{") return readBraced(src, i);
  if (src[i] === "\\") {
    let j = i + 1;
    while (j < src.length && /[A-Za-z]/.test(src[j])) j++;
    if (j === i + 1 && j < src.length) j++;
    return { content: src.slice(i, j), end: j };
  }
  return { content: src[i], end: i + 1 };
}

/** Convert an inline TeX snippet (without top-level `\frac`) to KICE inline markup. */
export function texToKiceInline(tex: string): string {
  let out = "";
  let i = 0;
  while (i < tex.length) {
    const ch = tex[i];
    if (ch === "\\") {
      let j = i + 1;
      if (j < tex.length && /[A-Za-z]/.test(tex[j])) {
        while (j < tex.length && /[A-Za-z]/.test(tex[j])) j++;
      } else if (j < tex.length) {
        j++;
      }
      const cmd = tex.slice(i + 1, j);
      if (cmd === "text" || cmd === "mathrm" || cmd === "operatorname") {
        const grp = readBraced(tex, j);
        if (grp) {
          out += grp.content;
          i = grp.end;
          continue;
        }
      } else if (cmd === "mathit") {
        const grp = readBraced(tex, j);
        if (grp) {
          out += `*${grp.content}*`;
          i = grp.end;
          continue;
        }
      } else if (cmd === "left" || cmd === "right") {
        i = j;
        continue;
      } else if (cmd in TEX_SYMBOLS) {
        out += TEX_SYMBOLS[cmd];
        i = j;
        continue;
      } else if (cmd === "|" || cmd === "{" || cmd === "}" || cmd === "%") {
        out += cmd === "|" ? "‖" : cmd;
        i = j;
        continue;
      }
      i = j;
      continue;
    }

    if (ch === "_" || ch === "^") {
      const arg = readArg(tex, i + 1);
      if (arg) {
        const inner = arg.content
          .replace(/\\text\{([^}]*)\}|\\mathrm\{([^}]*)\}/g, (_, a, b) => a ?? b ?? "")
          .replace(/\\ast|\\star|\*/g, "∗")
          .replace(/-/g, "−")
          .trim();
        out += inner.length === 1 && /[A-Za-z0-9+-]/.test(inner) ? `${ch}${inner}` : `${ch}{${inner}}`;
        i = arg.end;
        continue;
      }
    }

    if (ch === "{") {
      const grp = readBraced(tex, i);
      if (grp) {
        out += texToKiceInline(grp.content);
        i = grp.end;
        continue;
      }
    }

    if (ch === "-") {
      out += "−";
      i++;
      continue;
    }

    if (ch === "|") {
      out += "∣";
      i++;
      continue;
    }

    if (/[A-Za-z]/.test(ch)) {
      let j = i;
      while (j < tex.length && /[A-Za-z]/.test(tex[j])) j++;
      out += `*${tex.slice(i, j)}*`;
      i = j;
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

/** Match `<prefix>\frac{<num>}{<den>}<suffix>` at top-level brace depth 0. */
function parseTopLevelFraction(tex: string): { prefix: string; num: string; den: string; suffix: string } | null {
  let depth = 0;
  for (let i = 0; i < tex.length; i++) {
    const ch = tex[i];
    if (ch === "{") depth++;
    else if (ch === "}") depth = Math.max(0, depth - 1);
    else if (ch === "\\" && depth === 0) {
      const match = /^\\(?:d|t)?frac\b/.exec(tex.slice(i));
      if (!match) continue;
      const num = readArg(tex, i + match[0].length);
      if (!num) continue;
      const den = readArg(tex, num.end);
      if (!den) continue;
      return {
        prefix: tex.slice(0, i).trim(),
        num: num.content.trim(),
        den: den.content.trim(),
        suffix: tex.slice(den.end).trim(),
      };
    }
  }
  return null;
}

/** Estimate rendered box size of a TeX expression (used by built-in renderer and SSR KaTeX fallback). */
export function estimateTexSize(tex: string, ctx: KiceMathRenderContext): { width: number; height: number; baseline: number } {
  const frac = parseTopLevelFraction(tex);
  if (frac) {
    const termSize = ctx.display ? ctx.fontSize : ctx.fontSize * 0.88;
    const numInline = texToKiceInline(frac.num);
    const denInline = texToKiceInline(frac.den);
    const barW = Math.max(measureText(numInline, termSize), measureText(denInline, termSize)) + 4;
    const prefixInline = frac.prefix ? texToKiceInline(frac.prefix) : "";
    const suffixInline = frac.suffix ? texToKiceInline(frac.suffix) : "";
    const prefixW = prefixInline ? measureText(prefixInline, ctx.fontSize) + 2 : 0;
    const suffixW = suffixInline ? measureText(suffixInline, ctx.fontSize) + 3 : 0;
    const height = termSize * 2.4;
    return { width: prefixW + barW + suffixW, height, baseline: termSize * 1.15 };
  }
  const inline = texToKiceInline(tex);
  return {
    width: Math.max(ctx.fontSize * 0.6, measureText(inline, ctx.fontSize)),
    height: ctx.fontSize * 1.15,
    baseline: ctx.fontSize * 0.575,
  };
}

/** Zero-dependency built-in TeX-to-SVG fallback renderer. */
export function renderBuiltinTex(tex: string, ctx: KiceMathRenderContext): KiceResolvedMath {
  const frac = parseTopLevelFraction(tex);
  if (frac) {
    const termSize = ctx.display ? ctx.fontSize : ctx.fontSize * 0.88;
    const num = texToKiceInline(frac.num);
    const den = texToKiceInline(frac.den);
    const sign = frac.prefix ? texToKiceInline(frac.prefix) : undefined;
    const suffix = frac.suffix ? texToKiceInline(frac.suffix) : undefined;
    const { width, height, baseline } = estimateTexSize(tex, ctx);
    const node = renderMathFraction({
      sign,
      num,
      den,
      suffix,
      size: ctx.fontSize,
      termSize,
      voice: ctx.voice,
      theme: ctx.theme,
      x: width / 2,
      y: baseline,
      anchor: "middle",
    });
    return { node, width, height, baseline };
  }

  const inline = texToKiceInline(tex);
  const { width, height, baseline } = estimateTexSize(tex, ctx);
  const node = el(
    "g",
    { class: "kc-math" },
    richText(inline, {
      x: width / 2,
      y: baseline,
      anchor: "middle",
      baseline: "central",
      size: ctx.fontSize,
      fill: ctx.color,
      voice: ctx.voice,
      theme: ctx.theme,
    }),
  );
  return { node, width, height, baseline };
}

/**
 * Render a TeX expression using the configured `theme.mathRenderer` (e.g. MathJax or KaTeX)
 * or falling back cleanly to the built-in zero-dependency TeX renderer.
 */
export function renderMath(tex: string, ctx: KiceMathRenderContext): KiceResolvedMath {
  const custom = ctx.theme.mathRenderer?.(tex, ctx);
  if (custom) {
    const baseline = custom.baseline ?? custom.height / 2;
    const node = custom.node ?? el("g", { class: "kc-math-custom" }, rawSvg(custom.svg ?? ""));
    return { node, width: custom.width, height: custom.height, baseline };
  }
  return renderBuiltinTex(tex, ctx);
}

// ---------------------------------------------------------------------------
// Zero-dependency adapters for MathJax & KaTeX
// ---------------------------------------------------------------------------

export type MathJaxTex2Svg = (
  tex: string,
  options?: { display?: boolean },
) => string | { outerHTML?: string; innerHTML?: string } | null | undefined;

export interface MathJaxRendererOptions {
  /** Ratio of 1ex to font-size in px (default `0.45`, matches Computer Modern / TeX). */
  exRatio?: number;
  /** Replace `currentColor` with explicit ink color for strict SVG viewers (default `true`). */
  inlineColor?: boolean;
}

function parseSvgLength(raw: string | undefined, fontSize: number, exRatio: number): number | null {
  if (!raw) return null;
  const m = /^([+-]?\d*\.?\d+)\s*(ex|em|px)?$/i.exec(raw.trim());
  if (!m) return null;
  const val = Number(m[1]);
  if (!Number.isFinite(val)) return null;
  const unit = (m[2] ?? "px").toLowerCase();
  if (unit === "ex") return val * fontSize * exRatio;
  if (unit === "em") return val * fontSize;
  return val;
}

/**
 * Create a `KiceMathRenderer` backed by MathJax SVG output (`MathJax.tex2svg` or `mathjax-full`).
 * Produces pure vector SVG nested cleanly at the target font size and ink color.
 */
export function createMathJaxRenderer(tex2svg: MathJaxTex2Svg, opts: MathJaxRendererOptions = {}): KiceMathRenderer {
  const exRatio = opts.exRatio ?? 0.45;
  const inlineColor = opts.inlineColor !== false;
  return (tex, ctx) => {
    const raw = tex2svg(tex, { display: ctx.display });
    const html = typeof raw === "string" ? raw : raw?.innerHTML || raw?.outerHTML || "";
    const svgMatch = /<svg\b([^>]*)>([\s\S]*?)<\/svg>/i.exec(html);
    if (!svgMatch) return null;

    const attrsStr = svgMatch[1];
    let inner = svgMatch[2];
    const readAttr = (name: string) => new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i").exec(attrsStr)?.[1];

    const vb = readAttr("viewBox");
    const vbParts = vb?.trim().split(/[\s,]+/).map(Number);
    let width = parseSvgLength(readAttr("width"), ctx.fontSize, exRatio);
    let height = parseSvgLength(readAttr("height"), ctx.fontSize, exRatio);
    if ((width === null || height === null) && vbParts && vbParts.length === 4 && vbParts.every(Number.isFinite)) {
      const scale = ctx.fontSize / 1000;
      width ??= Math.abs(vbParts[2]) * scale;
      height ??= Math.abs(vbParts[3]) * scale;
    }
    if (!width || !height) return null;

    const styleAttr = readAttr("style") ?? "";
    const vaMatch = /vertical-align\s*:\s*([+-]?\d*\.?\d+)\s*(ex|em|px)/i.exec(styleAttr);
    const vaShift = vaMatch ? parseSvgLength(`${vaMatch[1]}${vaMatch[2]}`, ctx.fontSize, exRatio) ?? 0 : 0;
    const baseline = height + vaShift;

    let cleanAttrs = attrsStr
      .replace(/\s*\b(?:width|height|x|y|color|style|role|focusable)\s*=\s*"[^"]*"/gi, "")
      .trim();
    if (inlineColor) {
      cleanAttrs = cleanAttrs.replace(/currentColor/gi, escXml(ctx.color));
      inner = inner.replace(/currentColor/gi, escXml(ctx.color));
    }
    const open = `<svg ${cleanAttrs ? `${cleanAttrs} ` : ""}x="0" y="0" width="${n(width)}" height="${n(height)}" color="${escXml(ctx.color)}">`;
    return {
      svg: `${open}${inner}</svg>`,
      width,
      height,
      baseline: Number.isFinite(baseline) && baseline > 0 && baseline < height ? baseline : height / 2,
    };
  };
}

export interface KatexLike {
  renderToString(
    tex: string,
    options?: {
      displayMode?: boolean;
      throwOnError?: boolean;
      output?: "html" | "mathml" | "htmlAndMathml";
      [key: string]: unknown;
    },
  ): string;
}

export interface KatexRendererOptions {
  /** Additional options forwarded to `katex.renderToString`. */
  katexOptions?: Record<string, unknown>;
  /** Extra padding around the `<foreignObject>` box in px (default `4`). */
  padding?: number;
  /** Optional custom measurement callback (e.g. DOM `getBoundingClientRect` in browsers). */
  measure?: (tex: string, html: string, ctx: KiceMathRenderContext) => { width: number; height: number; baseline?: number };
}

/**
 * Create a `KiceMathRenderer` backed by KaTeX (`import katex from "katex"`).
 * Embeds rendered KaTeX markup inside a sized `<foreignObject>` so HTML/CSS math
 * integrates cleanly with axis margin reservation and tick collision avoidance.
 */
export function createKatexRenderer(katex: KatexLike, opts: KatexRendererOptions = {}): KiceMathRenderer {
  const pad = opts.padding ?? 4;
  return (tex, ctx) => {
    const html = katex.renderToString(tex, {
      displayMode: ctx.display,
      throwOnError: false,
      output: "html",
      ...opts.katexOptions,
    });
    const measured = opts.measure ? opts.measure(tex, html, ctx) : estimateTexSize(tex, ctx);
    const width = measured.width + pad * 2;
    const height = measured.height + pad * 2;
    const baseline = (measured.baseline ?? measured.height / 2) + pad;
    const svg =
      `<foreignObject class="kc-katex" x="0" y="0" width="${n(width)}" height="${n(height)}">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" style="font-size:${n(ctx.fontSize)}px;color:${escXml(ctx.color)};line-height:1.1;display:flex;align-items:center;justify-content:center;width:100%;height:100%;margin:0;padding:0;">` +
      html +
      `</div></foreignObject>`;
    return { svg, width, height, baseline };
  };
}
