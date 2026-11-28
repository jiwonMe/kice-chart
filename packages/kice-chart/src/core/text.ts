/**
 * KICE exam typography engine:
 * - Smart script font routing:
 *   * Pure ASCII numerals/Latin/math runs -> CMU Serif / STIX Two Text
 *   * Hangul runs (INCLUDING adjacent parentheses/punctuation like "(가)", "(월)", "(℃)", "〈...〉")
 *     -> KoPubWorldBatang (serif) or KoPubWorldDotum (gothic) so kerning around parentheses stays razor-tight!
 *   * Roman numerals (Ⅰ, Ⅱ, Ⅲ) -> KoPubWorldBatang / STIX Two Text (avoiding missing CMU glyphs)
 * - Typographic minus sign (−) for negative numbers
 * - Inline math formatting (*italic*, x_sub, x^sup) as SVG <tspan> children
 * - Vertical stacked Korean axis labels (e.g., 기 / 온 / 차 / 이)
 * - Vector circled Hangul badges for ㉠㉡㉢㉣
 */

import { el, n, type SvgChild, type SvgElement } from "./svg";
import type { KiceFontVoice, KiceTheme } from "./theme";

/** Format a numeric tick/data label with typographic minus sign (−), optional decimals, and optional thousands grouping */
export function formatKiceNumber(v: number, decimals?: number, groupThousands = false): string {
  if (!Number.isFinite(v)) return "";
  const clean = Object.is(v, -0) ? 0 : v;
  let raw = decimals !== undefined ? clean.toFixed(decimals) : String(Number(clean.toPrecision(10)));
  if (groupThousands) {
    const [intPart, fracPart] = raw.split(".");
    const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    raw = fracPart !== undefined ? `${grouped}.${fracPart}` : grouped;
  }
  return raw.replace(/^-/, "−");
}

function isCircledSymbolChar(cp: number): boolean {
  return (
    (cp >= 0x3260 && cp <= 0x327f) || // Enclosed CJK Hangul: ㉠ ㉡ ㉢ ㉣ ... ㉮ ㉯
    (cp >= 0x2460 && cp <= 0x24ff) // Enclosed Alphanumerics: ① ② ③ ... ⓐ ⓑ ⓒ ... Ⓐ Ⓑ Ⓒ
  );
}

function isRomanNumeralChar(cp: number): boolean {
  return cp >= 0x2160 && cp <= 0x217f; // Roman numerals Ⅰ Ⅱ Ⅲ Ⅳ ...
}

function isHangulOrCjkChar(cp: number): boolean {
  return (
    (cp >= 0xac00 && cp <= 0xd7af) || // Hangul syllables
    (cp >= 0x3130 && cp <= 0x318f) || // Hangul Jamo
    (cp >= 0x3000 && cp <= 0x303f) || // CJK punctuation (〈〉)
    (cp >= 0x4e00 && cp <= 0x9fff) || // CJK ideographs
    isRomanNumeralChar(cp) ||
    isCircledSymbolChar(cp)
  );
}

/** True when `s` is a single circled Unicode glyph (e.g. ㉠, ㉡, ⓐ, ①). */
export function isCircledSymbol(s: string): boolean {
  const trimmed = s.trim();
  const chars = [...trimmed];
  if (chars.length !== 1) return false;
  return isCircledSymbolChar(chars[0].codePointAt(0) ?? 0);
}

function containsHangulOrCjk(s: string): boolean {
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    if (isHangulOrCjkChar(cp) || ch === "℃") return true;
  }
  return false;
}

function containsHangulSyllable(s: string): boolean {
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    if ((cp >= 0xac00 && cp <= 0xd7af) || (cp >= 0x3130 && cp <= 0x318f)) return true;
  }
  return false;
}

function measurePlainChars(plain: string, fontSize: number): number {
  let w = 0;
  for (const ch of plain) {
    const cp = ch.codePointAt(0) ?? 0;
    if (isCircledSymbolChar(cp)) {
      w += fontSize * 0.96;
    } else if (isRomanNumeralChar(cp)) {
      w += fontSize * 0.72;
    } else if (isHangulOrCjkChar(cp)) {
      w += fontSize * 0.92;
    } else if (ch === " ") {
      w += fontSize * 0.26;
    } else if ("ilIj.,:;|∣!()[]'".includes(ch)) {
      w += fontSize * 0.34;
    } else if ("mwMW%℃".includes(ch)) {
      w += fontSize * 0.84;
    } else if (cp >= 0x41 && cp <= 0x5a) {
      w += fontSize * 0.68;
    } else if (ch === "−" || ch === "-" || ch === "+") {
      w += fontSize * 0.56;
    } else if (cp >= 0x30 && cp <= 0x39) {
      w += fontSize * 0.45;
    } else {
      w += fontSize * 0.52;
    }
  }
  return w;
}

/** Estimate rendered text width in px for Hangul, Latin, numerals, subscripts/superscripts, and math symbols */
export function measureText(text: string, fontSize: number, weight = 400, scaleX = 0.92): number {
  const tokenRe = /(\*[^*]+\*|[_^](?:\{[^}]+\}|[A-Za-z0-9+-]))/g;
  let w = 0;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) {
      w += measurePlainChars(text.slice(last, m.index), fontSize);
    }
    const tok = m[0];
    if (tok.startsWith("*") && tok.endsWith("*")) {
      w += measurePlainChars(tok.slice(1, -1), fontSize);
    } else {
      const inner = tok.startsWith("_{") || tok.startsWith("^{") ? tok.slice(2, -1) : tok.slice(1);
      w += measurePlainChars(inner, fontSize * 0.72);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) {
    w += measurePlainChars(text.slice(last), fontSize);
  }
  const scaled = isCircledSymbol(text) ? w : w * scaleX;
  return weight >= 600 ? scaled * 1.04 : scaled;
}

/** Strip inline math markup (*x*, _sub, ^sup) for plain width measurement */
export function stripMarkup(text: string): string {
  return text
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/_\{([^}]+)\}/g, "$1")
    .replace(/\^\{([^}]+)\}/g, "$1")
    .replace(/_([A-Za-z0-9]+)/g, "$1")
    .replace(/\^([A-Za-z0-9+-]+)/g, "$1");
}

function isMathCoreChar(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  return (
    (cp >= 0x30 && cp <= 0x39) || // 0-9
    (cp >= 0x41 && cp <= 0x5a) || // A-Z
    (cp >= 0x61 && cp <= 0x7a) || // a-z
    ch === "−" ||
    ch === "+" ||
    ch === "=" ||
    ch === "%" ||
    ch === "∣" ||
    ch === "|" ||
    ch === "±" ||
    ch === "×" ||
    ch === "·" ||
    ch === "∗" ||
    ch === "≤" ||
    ch === "≥" ||
    ch === "≠" ||
    ch === "≈"
  );
}

type ScriptRunKind = "math" | "hangul" | "serifSymbol";

/**
 * Standard Korean item identifiers that stay in Myeongjo (serif) in official KICE exams:
 * (가)(나)(다)(라)(마)(바)(사)(아)(자)(차)(카)(타)(파)(하) and (ㄱ)~(ㅎ).
 * Units like (년), (월), (초), (분), (개), (명) are intentionally excluded so they stay gothic.
 */
const KOREAN_SERIF_ITEM_RE = /\([가나다라마바사아자차카타파하ㄱ-ㅎ]\)/g;

/**
 * Split a plain text run into script-appropriate font spans:
 * - ASCII Latin/numerals/math symbols -> `mathFont` (Latin Modern Math)
 * - Parenthesized Korean item tags (`(가)`~`(하)`, `(ㄱ)`~`(ㅎ)`), circled symbols (`㉠㉡㉢`, `ⓐⓑⓒ`, `①②③`),
 *   and Roman numerals (`ⅠⅡⅢⅣ`) -> `serifFont` (SM중명조), matching official CSAT print.
 * - All other Hangul and adjacent punctuation (`()`, `[]`, `:`, `,`, `℃`) -> `hangulFont` (default gothic).
 */
function splitByScript(
  text: string,
  hangulFont: string,
  serifFont: string,
  mathFont: string,
  mathLetterSpacing?: string,
  mathBaselineShift?: string,
  hangulBaselineShift?: string,
): SvgChild[] {
  const attrsByKind: Record<ScriptRunKind, Record<string, string | undefined>> = {
    math: {
      "font-family": mathFont,
      "letter-spacing": mathLetterSpacing,
      "baseline-shift": mathBaselineShift,
    },
    hangul: {
      "font-family": hangulFont,
      "baseline-shift": hangulBaselineShift,
    },
    serifSymbol: {
      "font-family": serifFont,
    },
  };

  if (!containsHangulOrCjk(text)) {
    return [el("tspan", attrsByKind.math, text)];
  }

  const out: SvgChild[] = [];
  let buf = "";
  let bufKind: ScriptRunKind | null = null;

  const flush = () => {
    if (!buf || !bufKind) return;
    out.push(el("tspan", attrsByKind[bufKind], buf));
    buf = "";
  };

  const pushPlain = (chunk: string) => {
    for (const ch of chunk) {
      const cp = ch.codePointAt(0) ?? 0;
      let kind: ScriptRunKind;
      if (isCircledSymbolChar(cp) || isRomanNumeralChar(cp)) {
        kind = "serifSymbol";
      } else if (isMathCoreChar(ch)) {
        kind = "math";
      } else if (ch === "." && bufKind === "math") {
        // Keep decimal points inside numeric runs (e.g. "34.8")
        kind = "math";
      } else {
        kind = "hangul";
      }
      if (bufKind !== null && kind !== bufKind) {
        flush();
      }
      bufKind = kind;
      buf += ch;
    }
  };

  KOREAN_SERIF_ITEM_RE.lastIndex = 0;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = KOREAN_SERIF_ITEM_RE.exec(text)) !== null) {
    if (m.index > last) pushPlain(text.slice(last, m.index));
    if (bufKind !== null && bufKind !== "serifSymbol") flush();
    bufKind = "serifSymbol";
    buf += m[0];
    last = m.index + m[0].length;
  }
  if (last < text.length) pushPlain(text.slice(last));
  flush();
  return out;
}

/**
 * Convert ASCII letters A-Z / a-z and Greek lowercase α-ω to Unicode Mathematical Italic glyphs
 * so OpenType Math fonts like `Latin Modern Math` (single Regular face) render true TeX math italics natively
 * without browser faux-oblique double slanting.
 */
function toMathItalic(s: string): string {
  let out = "";
  for (const ch of s) {
    const code = ch.charCodeAt(0);
    if (code >= 0x41 && code <= 0x5a) {
      out += String.fromCodePoint(0x1d434 + (code - 0x41));
    } else if (ch === "h") {
      out += "\u210E";
    } else if (code >= 0x61 && code <= 0x7a) {
      out += String.fromCodePoint(0x1d44e + (code - 0x61));
    } else if (code >= 0x03b1 && code <= 0x03c9) {
      out += String.fromCodePoint(0x1d6fc + (code - 0x03b1));
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Parse lightweight KICE inline notation into SVG <tspan> children:
 * - `*a*` -> true Unicode Mathematical Italic in `Latin Modern Math`
 * - `m_V` or `m_{V}` -> subscript
 * - `10^3` or `10^{-2}` -> superscript
 * - Automatic Hangul vs Latin/Numeral font routing
 */
const ITALIC_SERIF_FONT = "STIX Two Text, CMU Serif, Times New Roman, Georgia, serif";

export function renderRichTextChildren(text: string, theme: KiceTheme, fontSize: number, voice?: KiceFontVoice): SvgChild[] {
  const isGothic = (voice ?? theme.defaultVoice) === "gothic";
  const hangulFont = isGothic ? theme.hangulGothicFont : theme.hangulSerifFont;
  const serifFont = theme.hangulSerifFont;
  const hangulBs = isGothic ? theme.gothicBaselineShift || undefined : undefined;
  const mathFont = theme.mathFontFamily;
  const mathLs = theme.mathLetterSpacing || undefined;
  const mathBs = theme.mathBaselineShift || undefined;
  // When Hangul and math italics share a single <text>, keep ASCII italics in a true
  // italic serif face instead of non-BMP U+1D4xx glyphs so SVG rasterizers (resvg) never drop Hangul runs.
  const hasHangul = containsHangulSyllable(text);
  const tokenRe = /(\*[^*]+\*|[_^](?:\{[^}]+\}|[A-Za-z0-9+-]))/g;
  const out: SvgChild[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) {
      out.push(...splitByScript(text.slice(last, m.index), hangulFont, serifFont, mathFont, mathLs, mathBs, hangulBs));
    }
    const tok = m[0];
    if (tok.startsWith("*") && tok.endsWith("*")) {
      const inner = tok.slice(1, -1);
      const mathGlyph = hasHangul ? inner : toMathItalic(inner);
      const isUnicodeMathItalic = mathGlyph !== inner;
      // Never set font-style="italic" on Unicode Mathematical Italic glyphs (𝐸, 𝑡, 𝑎, 𝜒):
      // browsers synthesize faux oblique on top of already-slanted glyphs (double slant).
      out.push(
        el(
          "tspan",
          {
            "font-family": isUnicodeMathItalic ? mathFont : ITALIC_SERIF_FONT,
            "font-style": isUnicodeMathItalic ? undefined : "italic",
            "letter-spacing": mathLs,
            "baseline-shift": mathBs,
          },
          mathGlyph,
        ),
      );
    } else if (tok.startsWith("_")) {
      const inner = tok.startsWith("_{") ? tok.slice(2, -1) : tok.slice(1);
      const isAlpha = /^[A-Za-z]+$/.test(inner);
      const subGlyph = isAlpha && !hasHangul ? toMathItalic(inner) : inner;
      const isUnicodeSubItalic = subGlyph !== inner;
      out.push(
        el(
          "tspan",
          {
            "font-size": fontSize * 0.72,
            dy: fontSize * 0.24,
            "font-family": isAlpha && !isUnicodeSubItalic ? ITALIC_SERIF_FONT : mathFont,
            "font-style": isAlpha && !isUnicodeSubItalic ? "italic" : undefined,
            "letter-spacing": mathLs,
            "baseline-shift": mathBs,
          },
          subGlyph,
        ),
      );
      out.push(el("tspan", { dy: -fontSize * 0.24 }, "\u200B"));
    } else if (tok.startsWith("^")) {
      const inner = tok.startsWith("^{") ? tok.slice(2, -1) : tok.slice(1);
      out.push(
        el(
          "tspan",
          {
            "font-size": fontSize * 0.72,
            dy: -fontSize * 0.34,
            "font-family": mathFont,
            "letter-spacing": mathLs,
            "baseline-shift": mathBs,
          },
          inner,
        ),
      );
      out.push(el("tspan", { dy: fontSize * 0.34 }, "\u200B"));
    }
    last = m.index + tok.length;
  }
  if (last < text.length) {
    out.push(...splitByScript(text.slice(last), hangulFont, serifFont, mathFont, mathLs, mathBs, hangulBs));
  }
  return out.length > 0 ? out : [text];
}

export interface RichTextOpts {
  x: number;
  y: number;
  anchor?: "start" | "middle" | "end";
  baseline?: "auto" | "central" | "hanging" | "alphabetic";
  size?: number;
  weight?: number;
  fill?: string;
  fontFamily?: string;
  voice?: KiceFontVoice;
  theme: KiceTheme;
  italic?: boolean;
  /** Optional horizontal scale (장평) override; defaults to `theme.textScaleX` (standalone circled glyphs stay 1:1). */
  scaleX?: number;
  /** Optional white text halo (for labels inside dark pie slices or over gridlines) */
  halo?: boolean;
  haloWidth?: number;
}

export function richText(text: string, opts: RichTextOpts): SvgElement {
  const size = opts.size ?? opts.theme.fontSize.tick;
  const children = renderRichTextChildren(text, opts.theme, size, opts.voice);
  const scaleX = opts.scaleX ?? opts.theme.textScaleX ?? 1;
  const attrs: Record<string, string | number | undefined> = {
    x: opts.x,
    y: opts.y,
    "text-anchor": opts.anchor ?? "start",
    "dominant-baseline": opts.baseline ?? "central",
    "font-size": size,
    "font-weight": opts.weight,
    "font-style": opts.italic ? "italic" : undefined,
    // Always anchor <text> central-baseline calculation to hangulSerifFont (SM중명조) so
    // SM중명조 (0), Gothic (-0.05em), and Latin Modern Math (-0.06em) share one unified optical baseline
    "font-family": opts.fontFamily ?? opts.theme.hangulSerifFont,
    fill: opts.fill ?? opts.theme.ink,
  };
  if (scaleX > 0 && scaleX !== 1 && !isCircledSymbol(text)) {
    attrs.transform = `translate(${n(opts.x)}, ${n(opts.y)}) scale(${n(scaleX)}, 1) translate(${n(-opts.x)}, ${n(-opts.y)})`;
  }
  if (opts.halo) {
    attrs.stroke = opts.theme.paper;
    attrs["stroke-width"] = opts.haloWidth ?? 3.4;
    attrs["paint-order"] = "stroke";
    attrs["stroke-linejoin"] = "round";
  }
  return el("text", attrs, children);
}

/**
 * Render a native KICE circled Unicode glyph (e.g. ㉠, ㉡, ㉢, ⓐ, ①) centered at `(cx, cy)`
 * using the authentic serif glyph from `theme.hangulSerifFont` (never a synthetic `<circle>`).
 */
export function renderCircledJamo(symbol: string, cx: number, cy: number, size: number, theme: KiceTheme, halo = false): SvgElement | null {
  const glyph = symbol.trim();
  if (!isCircledSymbol(glyph)) return null;
  const textNode = el(
    "text",
    {
      class: halo ? undefined : "kc-circled-jamo",
      x: cx,
      y: cy,
      "text-anchor": "middle",
      "dominant-baseline": "central",
      "font-size": size,
      "font-family": theme.hangulSerifFont,
      fill: theme.ink,
    },
    glyph,
  );
  if (!halo) return textNode;
  // White paper backing disc fills the glyph interior cleanly over shaded pie slices / gridlines
  // while still rendering the authentic native Unicode glyph (never a synthetic stroked border).
  return el(
    "g",
    { class: "kc-circled-jamo" },
    el("circle", { cx, cy, r: size * 0.48, fill: theme.paper, stroke: "none" }),
    textNode,
  );
}

function fractionRuleWidth(num: string, den: string, termSize: number): number {
  return Math.max(measureText(num, termSize), measureText(den, termSize)) + 4;
}

/**
 * Render a stacked vertical mathematical fraction with optional leading sign and trailing expression,
 * e.g. `−` `1/16` `*E*_0` (used in physics energy-level diagrams).
 */
export function renderMathFraction(opts: {
  sign?: string;
  num: string;
  den: string;
  suffix?: string;
  /** Defaults to compact script-sized terms in inline fractions. */
  termSize?: number;
  voice?: KiceFontVoice;
  x: number;
  y: number;
  anchor?: "end" | "start" | "middle";
  size?: number;
  theme: KiceTheme;
}): SvgElement {
  const size = opts.size ?? opts.theme.fontSize.tick;
  const fracFs = opts.termSize ?? size * 0.88;
  const barW = fractionRuleWidth(opts.num, opts.den, fracFs);
  const signW = opts.sign ? measureText(opts.sign, size) + 2 : 0;
  const suffixW = opts.suffix ? measureText(opts.suffix, size) + 3 : 0;
  const totalW = signW + barW + suffixW;

  const startX = opts.anchor === "end" ? opts.x - totalW : opts.anchor === "middle" ? opts.x - totalW / 2 : opts.x;
  const barX = startX + signW;
  const barCx = barX + barW / 2;

  const children: SvgElement[] = [];
  if (opts.sign) {
    children.push(
      richText(opts.sign, {
        x: startX,
        y: opts.y,
        anchor: "start",
        size,
        theme: opts.theme,
      }),
    );
  }
  const ruleStroke = Math.max(0.85, fracFs * 0.044);
  children.push(
    richText(opts.num, {
      x: barCx,
      y: opts.y - fracFs * 0.64,
      anchor: "middle",
      voice: opts.voice,
      size: fracFs,
      theme: opts.theme,
    }),
    el("line", {
      x1: barX,
      y1: opts.y,
      x2: barX + barW,
      y2: opts.y,
      stroke: opts.theme.ink,
      "stroke-width": ruleStroke,
    }),
    richText(opts.den, {
      x: barCx,
      y: opts.y + fracFs * 0.66,
      anchor: "middle",
      voice: opts.voice,
      size: fracFs,
      theme: opts.theme,
    }),
  );
  if (opts.suffix) {
    children.push(
      richText(opts.suffix, {
        x: barX + barW + 2.5,
        y: opts.y,
        anchor: "start",
        size,
        theme: opts.theme,
      }),
    );
  }
  return el("g", { class: "kc-math-fraction" }, children);
}

/**
 * Render a Korean KICE-style vertical stacked axis title (e.g., 기 / 온 / 차 / 이).
 * Multi-line strings split by `\n` are stacked line by line; a single Korean string
 * splits into single characters (preserving parenthesized units like "(m)" as one line).
 */
export function splitVerticalStackLines(label: string): string[] {
  if (label.includes("\n")) return label.split("\n").filter((s) => s.length > 0);
  const lines: string[] = [];
  const re = /\([^)]+\)|[^\s]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(label)) !== null) {
    lines.push(m[0]);
  }
  return lines;
}

export function verticalStackText(
  label: string,
  opts: {
    x: number;
    cy: number;
    theme: KiceTheme;
    size?: number;
    lineHeight?: number;
    fill?: string;
    voice?: KiceFontVoice;
  },
): SvgElement {
  const size = opts.size ?? opts.theme.fontSize.axisLabel;
  const lines = splitVerticalStackLines(label);
  const lh = opts.lineHeight ?? size * 1.18;
  const totalH = (lines.length - 1) * lh;
  const y0 = opts.cy - totalH / 2;
  return el(
    "g",
    { class: "kc-axis-title-vertical" },
    lines.map((line, i) =>
      richText(line, {
        x: opts.x,
        y: y0 + i * lh,
        anchor: "middle",
        baseline: "central",
        size,
        fill: opts.fill ?? opts.theme.ink,
        voice: opts.voice,
        theme: opts.theme,
      }),
    ),
  );
}

/** Measure max line width of a vertical-stacked label */
export function verticalStackWidth(label: string, size: number): number {
  const lines = splitVerticalStackLines(label);
  let maxW = size;
  for (const line of lines) {
    maxW = Math.max(maxW, measureText(line, size));
  }
  return maxW;
}
