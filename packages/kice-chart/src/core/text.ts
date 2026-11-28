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

import { el, type SvgChild, type SvgElement } from "./svg";
import type { KiceFontVoice, KiceTheme } from "./theme";

/** Format a numeric tick label with typographic minus sign (−) and optional decimal precision */
export function formatKiceNumber(v: number, decimals?: number): string {
  if (!Number.isFinite(v)) return "";
  const clean = Object.is(v, -0) ? 0 : v;
  const raw = decimals !== undefined ? clean.toFixed(decimals) : String(Number(clean.toPrecision(10)));
  return raw.replace(/^-/, "−");
}

function isHangulOrCjkChar(cp: number): boolean {
  return (
    (cp >= 0xac00 && cp <= 0xd7af) || // Hangul syllables
    (cp >= 0x3130 && cp <= 0x318f) || // Hangul Jamo
    (cp >= 0x3000 && cp <= 0x303f) || // CJK punctuation (〈〉)
    (cp >= 0x4e00 && cp <= 0x9fff) || // CJK ideographs
    (cp >= 0x2160 && cp <= 0x217f) // Roman numerals Ⅰ Ⅱ Ⅲ
  );
}

function containsHangulOrCjk(s: string): boolean {
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    if (isHangulOrCjkChar(cp) || ch === "℃") return true;
  }
  return false;
}

/** Estimate rendered text width in px for Hangul, Latin, numerals, and math symbols */
export function measureText(text: string, fontSize: number, weight = 400): number {
  const plain = stripMarkup(text);
  let w = 0;
  for (const ch of plain) {
    const cp = ch.codePointAt(0) ?? 0;
    if (isHangulOrCjkChar(cp)) {
      w += fontSize * 0.92;
    } else if (ch === " ") {
      w += fontSize * 0.26;
    } else if ("ilIj.,:;|!()[]'".includes(ch)) {
      w += fontSize * 0.34;
    } else if ("mwMW%℃".includes(ch)) {
      w += fontSize * 0.84;
    } else if (ch === "−" || ch === "-" || ch === "+") {
      w += fontSize * 0.56;
    } else if (cp >= 0x30 && cp <= 0x39) {
      w += fontSize * 0.47;
    } else {
      w += fontSize * 0.52;
    }
  }
  return weight >= 600 ? w * 1.04 : w;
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
    ch === "%"
  );
}

/**
 * Split a plain text run into Hangul vs Latin/numeral/math runs.
 * Key typographic rule: punctuation like `()`, `[]`, `:`, `.`, `,`, `~`, `*`, `℃`
 * stays in the Hangul font whenever the string contains Hangul/℃, eliminating the
 * wide kerning gaps that happen when mixing CMU Serif parentheses with Korean fonts.
 */
function splitByScript(
  text: string,
  hangulFont: string,
  mathFont: string,
  mathLetterSpacing?: string,
  mathBaselineShift?: string,
  hangulBaselineShift?: string,
): SvgChild[] {
  const mathAttrs: Record<string, string | undefined> = {
    "font-family": mathFont,
    "letter-spacing": mathLetterSpacing,
    "baseline-shift": mathBaselineShift,
  };
  const hangulAttrs: Record<string, string | undefined> = {
    "font-family": hangulFont,
    "baseline-shift": hangulBaselineShift,
  };

  const hasKr = containsHangulOrCjk(text);
  if (!hasKr) {
    return [el("tspan", mathAttrs, text)];
  }

  // If string has Hangul and NO ASCII alphanumeric math characters at all (e.g. "(가)", "(월)", "(℃)", "(기상청)", "〈작물별 재배 면적〉"),
  // keep the entire string in a single Korean font run for flawless native kerning!
  let hasMathCore = false;
  for (const ch of text) {
    if (isMathCoreChar(ch)) {
      hasMathCore = true;
      break;
    }
  }
  if (!hasMathCore) {
    return [el("tspan", hangulAttrs, text)];
  }

  const out: SvgChild[] = [];
  let buf = "";
  let bufIsMath: boolean | null = null;

  const flush = () => {
    if (!buf) return;
    out.push(el("tspan", bufIsMath ? mathAttrs : hangulAttrs, buf));
    buf = "";
  };

  for (const ch of text) {
    const isMath = isMathCoreChar(ch);
    // Keep decimal points inside numeric runs (e.g. "34.8")
    if (ch === "." && bufIsMath === true) {
      buf += ch;
      continue;
    }
    if (bufIsMath !== null && isMath !== bufIsMath) {
      flush();
    }
    bufIsMath = isMath;
    buf += ch;
  }
  flush();
  return out;
}

/**
 * Convert ASCII letters A-Z / a-z to Unicode Mathematical Italic glyphs (U+1D434..U+1D467)
 * so OpenType Math fonts like `Latin Modern Math` (single Regular face) render true TeX math italics natively.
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
export function renderRichTextChildren(text: string, theme: KiceTheme, fontSize: number, voice?: KiceFontVoice): SvgChild[] {
  const isGothic = (voice ?? theme.defaultVoice) === "gothic";
  const hangulFont = isGothic ? theme.hangulGothicFont : theme.hangulSerifFont;
  const hangulBs = isGothic ? theme.gothicBaselineShift || undefined : undefined;
  const mathFont = theme.mathFontFamily;
  const mathLs = theme.mathLetterSpacing || undefined;
  const mathBs = theme.mathBaselineShift || undefined;
  const tokenRe = /(\*[^*]+\*|[_^](?:\{[^}]+\}|[A-Za-z0-9+-]))/g;
  const out: SvgChild[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) {
      out.push(...splitByScript(text.slice(last, m.index), hangulFont, mathFont, mathLs, mathBs, hangulBs));
    }
    const tok = m[0];
    if (tok.startsWith("*") && tok.endsWith("*")) {
      const inner = tok.slice(1, -1);
      out.push(
        el(
          "tspan",
          {
            "font-family": mathFont,
            "font-style": "italic",
            "letter-spacing": mathLs,
            "baseline-shift": mathBs,
          },
          toMathItalic(inner),
        ),
      );
    } else if (tok.startsWith("_")) {
      const inner = tok.startsWith("_{") ? tok.slice(2, -1) : tok.slice(1);
      const isAlpha = /^[A-Za-z]+$/.test(inner);
      out.push(
        el(
          "tspan",
          {
            "font-size": fontSize * 0.72,
            dy: fontSize * 0.24,
            "font-family": mathFont,
            "font-style": isAlpha ? "italic" : undefined,
            "letter-spacing": mathLs,
            "baseline-shift": mathBs,
          },
          isAlpha ? toMathItalic(inner) : inner,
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
    out.push(...splitByScript(text.slice(last), hangulFont, mathFont, mathLs, mathBs, hangulBs));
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
  /** Optional white text halo (for labels inside dark pie slices or over gridlines) */
  halo?: boolean;
  haloWidth?: number;
}

export function richText(text: string, opts: RichTextOpts): SvgElement {
  const size = opts.size ?? opts.theme.fontSize.tick;
  const children = renderRichTextChildren(text, opts.theme, size, opts.voice);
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
  if (opts.halo) {
    attrs.stroke = opts.theme.paper;
    attrs["stroke-width"] = opts.haloWidth ?? 3.4;
    attrs["paint-order"] = "stroke";
    attrs["stroke-linejoin"] = "round";
  }
  return el("text", attrs, children);
}

/** Map Unicode circled Korean Jamo / letters / numbers to base glyphs for crisp vector badge rendering */
const CIRCLED_GLYPH: Record<string, { ch: string; italic?: boolean }> = {
  "㉠": { ch: "ㄱ" },
  "㉡": { ch: "ㄴ" },
  "㉢": { ch: "ㄷ" },
  "㉣": { ch: "ㄹ" },
  "㉤": { ch: "ㅁ" },
  "ⓐ": { ch: "a" },
  "ⓑ": { ch: "b" },
  "ⓒ": { ch: "c" },
  "①": { ch: "1" },
  "②": { ch: "2" },
  "③": { ch: "3" },
  "④": { ch: "4" },
  "⑤": { ch: "5" },
};

/** Render a crisp KICE vector circled badge (e.g. ㉠, ㉡, ㉢, ⓐ, ①) centered at (cx, cy) */
export function renderCircledJamo(symbol: string, cx: number, cy: number, size: number, theme: KiceTheme, halo = false): SvgElement | null {
  const entry = CIRCLED_GLYPH[symbol.trim()];
  if (!entry) return null;
  const r = size * 0.64;
  const isLatinOrNum = /^[a-z0-9]$/i.test(entry.ch);
  const children: SvgElement[] = [];
  if (halo) {
    children.push(el("circle", { cx, cy, r: r + 1.8, fill: theme.paper, stroke: "none" }));
  }
  children.push(
    el("circle", { cx, cy, r, fill: theme.paper, stroke: theme.ink, "stroke-width": 0.85 }),
    el(
      "text",
      {
        x: cx,
        y: cy + 0.35,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        "font-size": size * 0.8,
        "font-family": isLatinOrNum ? theme.mathFontFamily : theme.hangulSerifFont,
        fill: theme.ink,
      },
      entry.ch,
    ),
  );
  return el("g", { class: "kc-circled-jamo" }, children);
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
  x: number;
  y: number;
  anchor?: "end" | "start" | "middle";
  size?: number;
  theme: KiceTheme;
}): SvgElement {
  const size = opts.size ?? opts.theme.fontSize.tick;
  const fracFs = size * 0.88;
  const numW = measureText(opts.num, fracFs);
  const denW = measureText(opts.den, fracFs);
  const barW = Math.max(numW, denW) + 5;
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
  children.push(
    richText(opts.num, {
      x: barCx,
      y: opts.y - fracFs * 0.62,
      anchor: "middle",
      size: fracFs,
      theme: opts.theme,
    }),
    el("line", {
      x1: barX,
      y1: opts.y,
      x2: barX + barW,
      y2: opts.y,
      stroke: opts.theme.ink,
      "stroke-width": 0.85,
    }),
    richText(opts.den, {
      x: barCx,
      y: opts.y + fracFs * 0.66,
      anchor: "middle",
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
