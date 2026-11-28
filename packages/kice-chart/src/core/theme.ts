/**
 * KICE exam paper visual tokens & theme presets.
 * Calibrated directly against official CSAT / KICE mock exam print figures.
 */

import type { KiceAxisTitleRenderer } from "../spec/types";
import type { KiceMathRenderer } from "./math";

export type KiceFontVoice = "serif" | "gothic";

export interface KiceTheme {
  name: string;
  /** Paper background color */
  paper: string;
  /** Primary black ink for frame, axes, text, and outlines */
  ink: string;
  /** Secondary ink for minor ticks and subtle notes */
  inkMuted: string;
  /** Gridline color */
  grid: string;
  /** Default gridline dasharray ("2.5 2" or "none") */
  gridDash: string;
  /** Diagonal hatch pitch and line weight in native SVG pixels. */
  hatch?: { spacing: number; strokeWidth: number };
  /** Staggered polka-dot pattern tile pitch and dot radius in native SVG pixels (default spacing 11.5, radius 0.95). */
  dots?: { spacing?: number; radius?: number };
  /** Grayscale fill ramp for bars, pie slices, areas (light -> dark) */
  fills: {
    white: string;
    light: string;
    mid: string;
    dark: string;
    black: string;
  };
  /** Print stroke weights (px at 1x CSS/SVG coordinates) */
  stroke: {
    frame: number;
    axis: number;
    zeroLine: number;
    grid: number;
    tick: number;
    dataLine: number;
    barOutline: number;
    leader: number;
    dropLine: number;
    legendBox: number;
  };
  /** Default text voice for Korean labels ("serif" = 명조/바탕, "gothic" = 돋움/고딕) */
  defaultVoice: KiceFontVoice;
  /** Combined fallback font family */
  fontFamily: string;
  /** Numerals, Latin letters, and math variables (Latin Modern Math) */
  mathFontFamily: string;
  /** Letter spacing for Latin Modern Math runs (tightens wide OpenType Math side-bearings) */
  mathLetterSpacing: string;
  /** Global horizontal text scale / 장평 (default 0.92, matching KICE exam typesetting; set 1 to disable). Circled glyphs stay circular. */
  textScaleX?: number;
  /** Scale multiplier for coordinate axis arrowhead markers (default 2). */
  axisArrowScale?: number;
  /** Vertical baseline-shift for Latin Modern Math runs to optically align with SM중명조 */
  mathBaselineShift: string;
  /** Vertical baseline-shift for Gothic Korean runs (AppleGothic/신명중고딕) to optically align with SM중명조 */
  gothicBaselineShift: string;
  /** Korean serif — SM중명조 */
  hangulSerifFont: string;
  /** Korean gothic — KoPubWorldDotum Medium matches official KICE diagram labels */
  hangulGothicFont: string;
  /** Font sizes (px) calibrated to official KICE exam print proportions */
  fontSize: {
    title: number;
    axisLabel: number;
    unit: number;
    tick: number;
    dataLabel: number;
    legend: number;
    footnote: number;
    caption: number;
  };
  /** Corner radii — strictly 0 for authentic KICE print */
  radius: number;
  radiusMark: number;
  /** Optional pluggable TeX/LaTeX math renderer (e.g. MathJax, KaTeX, or custom). */
  mathRenderer?: KiceMathRenderer;
  /** Optional custom axis title renderer override. */
  axisTitleRenderer?: KiceAxisTitleRenderer;
}

// Unquoted CSS font-family lists work identically in browsers AND resvg/usvg (which skips quoted fallback lists)
export const KICE_MATH_FONT =
  "Latin Modern Math, Latin Modern Roman, CMU Serif, STIX Two Text, Times New Roman, Georgia, serif";
export const KICE_HANGUL_SERIF_FONT =
  "SM JMyungJo Std, SM중명조 Std, SM중명조, 신명중명조, KoPubWorldBatang, Hakgyoansim Bareonbatang, AppleMyungjo, Nanum Myeongjo, Noto Serif KR, Batang, serif";
export const KICE_HANGUL_GOTHIC_FONT =
  "SM JGothic Std, SM중고딕 Std, SM중고딕, 신명중고딕, HY중고딕, AppleGothic, KoPubWorldDotum, Hakgyoansim Bareondotum, Apple SD Gothic Neo, Noto Sans KR, Malgun Gothic, sans-serif";
export const KICE_SERIF_FONT = `${KICE_MATH_FONT}, ${KICE_HANGUL_SERIF_FONT}`;
export const KICE_GOTHIC_FONT = KICE_HANGUL_GOTHIC_FONT;

/**
 * Classic KICE CSAT print theme:
 * Dual-voice typography (CMU/STIX serif for numerals & math + KoPubWorldBatang Medium for serif Korean
 * + KoPubWorldDotum Medium for gothic Korean), crisp hairline print strokes, sharp 90° corners.
 */
export const kicePrintTheme: KiceTheme = {
  name: "kice-print",
  paper: "#FFFFFF",
  ink: "#0D0D0D",
  inkMuted: "#333333",
  grid: "#262626",
  gridDash: "2.5 2",
  fills: {
    white: "#FFFFFF",
    light: "#E2E2E2",
    mid: "#B2B2B2",
    dark: "#4A4A4A",
    black: "#181818",
  },
  stroke: {
    frame: 0.9,
    axis: 0.95,
    zeroLine: 0.8,
    grid: 0.78,
    tick: 0.72,
    dataLine: 1.6,
    barOutline: 0.68,
    leader: 0.68,
    dropLine: 0.68,
    legendBox: 0.8,
  },
  defaultVoice: "gothic",
  fontFamily: KICE_SERIF_FONT,
  mathFontFamily: KICE_MATH_FONT,
  mathLetterSpacing: "-0.03em",
  textScaleX: 0.92,
  axisArrowScale: 2,
  mathBaselineShift: "-0.035em",
  gothicBaselineShift: "-0.05em",
  hangulSerifFont: KICE_HANGUL_SERIF_FONT,
  hangulGothicFont: KICE_HANGUL_GOTHIC_FONT,
  fontSize: {
    title: 17,
    axisLabel: 16,
    unit: 14.5,
    tick: 15.5,
    dataLabel: 16,
    legend: 14,
    footnote: 12.5,
    caption: 19.5,
  },
  radius: 0,
  radiusMark: 0,
};

/**
 * Gothic Korean variant for geography/social-studies labels while preserving
 * CMU/STIX serif numerals and math expressions.
 */
export const kiceGothicTheme: KiceTheme = {
  ...kicePrintTheme,
  name: "kice-gothic",
  defaultVoice: "gothic",
  fontFamily: KICE_GOTHIC_FONT,
};

export type KiceThemePreset = "kice-print" | "kice-gothic";

export const kiceThemes: Record<KiceThemePreset, KiceTheme> = {
  "kice-print": kicePrintTheme,
  "kice-gothic": kiceGothicTheme,
};

export function resolveKiceTheme(input?: KiceThemePreset | Partial<KiceTheme>): KiceTheme {
  if (!input) return kicePrintTheme;
  if (typeof input === "string") return kiceThemes[input] ?? kicePrintTheme;
  return {
    ...kicePrintTheme,
    ...input,
    fills: { ...kicePrintTheme.fills, ...(input.fills ?? {}) },
    stroke: { ...kicePrintTheme.stroke, ...(input.stroke ?? {}) },
    fontSize: { ...kicePrintTheme.fontSize, ...(input.fontSize ?? {}) },
  };
}
