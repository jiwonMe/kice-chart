/**
 * Strongly-typed JSON-serializable chart specs for KICE (수능·평가원) print charts.
 */

import type { KiceFillStyle, KiceLineStyle, KiceMarkerShape } from "../core/patterns";
import type { KiceFontVoice, KiceTheme, KiceThemePreset } from "../core/theme";

export interface KiceFrameSides {
  top?: boolean;
  right?: boolean;
  bottom?: boolean;
  left?: boolean;
}

/**
 * Plot frame style:
 * - "box": closed 4-sided rectangle (default)
 * - "u": open-top 3-sided frame (left + bottom + right; classic KICE precipitation/bar style)
 * - "axes": L-shaped axes with arrowheads
 * - "none": no outer border
 * - `{ top?, right?, bottom?, left? }`: custom per-side borders
 */
export type KiceFrameStyle = "box" | "u" | "axes" | "none" | KiceFrameSides;

export interface KiceTickSpec {
  value: number;
  label: string;
}

export interface KiceAxisTitleBox {
  /** Total horizontal width in px (used for axis margin reservation). */
  width: number;
  /** Total vertical height in px. */
  height: number;
  /** Collision boxes relative to (centerX = 0, topY = 0) for per-tick displacement. */
  boxes: readonly { x: number; y: number; w: number; h: number }[];
  /** Render the axis title centered horizontally at `cx` with its top edge at `top`. */
  render: (cx: number, top: number) => import("../core/svg").SvgElement;
}

export interface KiceAxisTitleRenderContext {
  axis: KiceAxisSpec;
  side: "left" | "right" | "bottom" | "top";
  fontSize: number;
  unitFontSize: number;
  voice?: KiceFontVoice;
  theme: KiceTheme;
}

/** Custom axis title renderer hook. Return null/undefined to fall back to default layout. */
export type KiceAxisTitleRenderer = (ctx: KiceAxisTitleRenderContext) => KiceAxisTitleBox | null | undefined;

/**
 * Composable, customizable layout options for axis titles.
 * Supports upright multi-column vertical stacks, horizontal lines, and TeX math (`$...$` or `math`)
 * rendered via MathJax, KaTeX, custom renderers, or the built-in zero-dependency fallback.
 */
export interface KiceAxisLabelLayout {
  /** Text flow: "vertical" (stacked upright glyphs/columns) or "horizontal" (lines or TeX math). */
  orientation?: "vertical" | "horizontal";
  /** Position along the axis: "top" (upper end / arrow), "center" (plot midpoint), or "bottom". */
  align?: "top" | "center" | "bottom";
  /** Reference for "top" alignment: "arrow" (arrow tip, default) or "plot" (top of plot box). */
  anchorTo?: "arrow" | "plot";
  /** Explicit columns for vertical orientation (e.g. ["심장 박동 수", "(상댓값)"] or ["세포 1개당", "DNA 상대량"]).
   *  When omitted, `axis.label` splits vertical columns on `\t` and horizontal lines on `\n`. */
  columns?: string[];
  /** Explicit TeX/LaTeX math string (alternative to `$...$` delimiters inside `axis.label`). */
  math?: string;
  /** Horizontal gap between the title and the axis/ticks in px (default: `0.28 * fontSize`). */
  gap?: number;
  /** Center-to-center spacing between vertical columns in px (default: `1.2 * fontSize`). */
  columnGap?: number;
  /** Row/line advance in px (default: `fontSize` for vertical glyphs, `1.15 * fontSize` for horizontal lines). */
  lineHeight?: number;
  /** Extra vertical space at word boundaries in vertical columns in px (default: `0.38 * fontSize`). */
  wordGap?: number;
  /** Vertical gap between title and `unit` in px (default: `0.15 * fontSize`). */
  unitGap?: number;
  /** How `(...)` segments render in vertical columns: "arc" (vertical rotated caps, default) or "inline" (single horizontal row). */
  parenStyle?: "arc" | "inline";
  /** Font size override in px (defaults to `theme.fontSize.axisLabel`). */
  fontSize?: number;
  /** Manual `[dx, dy]` offset in px for fine-tuning placement. */
  offset?: [number, number];
  /** Per-axis custom title renderer override (runtime only; not JSON-serializable). */
  render?: KiceAxisTitleRenderer;
}

export interface KiceAxisSpec {
  /** Axis title (e.g., "기온 차이", "심장 박동 수\t(상댓값)", "$\\frac{E_3}{E_1}$") */
  label?: string;
  /** Composable layout & typography options for the axis title (opt-in; preserves legacy defaults when omitted). */
  labelLayout?: KiceAxisLabelLayout;
  /** Render Korean axis title vertically stacked character-by-character (default true for Y axes) */
  verticalStack?: boolean;
  /** Unit shown at top of Y-axis or right end of X-axis, e.g. "(℃)", "(mm)", "(%)" */
  unit?: string;
  /** Fixed [min, max] numeric domain */
  domain?: [number, number];
  /** Invert axis direction (e.g. ocean depth 0 -> 200m downward, apparent magnitude 14 -> 19) */
  reverse?: boolean;
  /** Logarithmic scale */
  scale?: "linear" | "log";
  /** Explicit major tick values (or symbolic { value, label } ticks like { value: 4, label: "4*a*" }) */
  ticks?: (number | KiceTickSpec)[];
  /** Explicit tick step */
  step?: number;
  /** Number of minor subdivisions per major tick interval (e.g. 2 or 4) */
  minorSubdivisions?: number;
  /** Tick mark direction: "in" (default for box frame), "out", "cross" (straddling axis), "none" */
  tickDir?: "in" | "out" | "cross" | "none";
  /** Show dashed gridlines at major ticks */
  grid?: boolean;
  /** Also show dashed gridlines at minor tick subdivisions */
  minorGrid?: boolean;
  /** Draw KICE wavy axis break symbol (≈) near the low end of the axis */
  axisBreak?: boolean;
  /** Draw X-axis across y=0 inside the plot (for signed Y domains like waves or magnetic fields) */
  crossZero?: boolean;
  /** Show origin "0" label at bottom-left / zero-axis intersection */
  showOrigin?: boolean;
  /** Decimal digits for numeric tick formatting */
  decimals?: number;
  /** Whether to force-include 0 in auto domain (default true for bar/combo, false for scatter) */
  zero?: boolean;
  /** Axis placement override: "bottom" | "top" for X, "left" | "right" for Y */
  position?: "bottom" | "top" | "left" | "right";
  /** Draw arrowhead at positive axis end (default true when frameStyle === "axes") */
  arrow?: boolean;
  /** Also draw arrowhead at negative/start axis end (e.g. bidirectional Y-axis ↑↓) */
  arrowStart?: boolean;
  /** Hide tick labels while keeping ticks/grid */
  hideLabels?: boolean;
  /** Hide the 0 tick label (useful when X=0 and Y=0 share one corner label) */
  hideZero?: boolean;
  /** Optional Korean font voice override for this axis label */
  labelVoice?: KiceFontVoice;
}

export type KiceLegendPosition =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "bottom"
  | "top"
  | "right"
  | "none";

export interface KiceLegendItem {
  label: string;
  kind?: "bar" | "line" | "marker";
  fill?: KiceFillStyle | string;
  lineStyle?: KiceLineStyle;
  marker?: KiceMarkerShape;
  strokeWidth?: number;
  strokeColor?: string;
}

export interface KiceLegendSpec {
  position?: KiceLegendPosition;
  /** Show 1px black border box around legend (default true in KICE charts) */
  framed?: boolean;
  /** Horizontal row vs vertical stack (default: horizontal for bottom/top, vertical for corners) */
  layout?: "row" | "column";
  /** Inset (px) from plot border for inside-corner legends (0 = flush against plot frame) */
  inset?: number;
  /** Optional horizontal/vertical internal padding overrides (px) */
  padX?: number;
  padY?: number;
  /** Bar swatch proportion: "square" (default for bar charts) or "wide" (matches combo line width) */
  swatchStyle?: "square" | "wide";
  /** Korean font voice for legend labels */
  voice?: KiceFontVoice;
  /** Explicit legend items override */
  items?: KiceLegendItem[];
}

/** Measured legend layout for print reproductions. */
export interface KiceMeasuredLegendSpec extends KiceLegendSpec {
  columns?: number;
  swatchSize?: [number, number];
  rowHeight?: number;
  origin?: [number, number];
}

export interface KiceDropLineAnnotation {
  kind: "dropline";
  /** Data x value (numeric or category string) */
  x: number | string;
  /** Data y value */
  y: number;
  /** Which axis to use if dual-axis ("y" | "y2") */
  axis?: "y" | "y2";
  /** Drop to X axis (default true) */
  toX?: boolean;
  /** Drop to Y axis (default true) */
  toY?: boolean;
  /** Optional symbolic tick label placed on X axis at this drop-line */
  xLabel?: string;
  /** Side of X axis for xLabel (default "bottom") */
  xLabelSide?: "bottom" | "top";
  /** Optional symbolic tick label placed on Y axis at this drop-line */
  yLabel?: string;
  /** Side of Y axis for yLabel (default "left" for y, "right" for y2) */
  yLabelSide?: "left" | "right";
  /** Highlight point dot at (x, y) */
  dot?: boolean;
  /** Optional dot radius override (default 3.2) */
  dotRadius?: number;
  /** Optional point callout label */
  label?: string;
  /** Offset [dx, dy] for callout label */
  labelOffset?: [number, number];
  /** Draw thin straight leader line from point to label */
  leader?: boolean;
  /** Optional Korean font voice override for callout/tick labels */
  voice?: KiceFontVoice;
}

export interface KiceReferenceLineAnnotation {
  kind: "hline" | "vline";
  value: number | string;
  axis?: "y" | "y2";
  label?: string;
  lineStyle?: KiceLineStyle;
}

export interface KiceBandAnnotation {
  kind: "xband" | "yband";
  from: number;
  to: number;
  label?: string;
  fill?: KiceFillStyle | string;
  opacity?: number;
}

export interface KiceTextAnnotation {
  kind: "callout";
  x: number | string;
  y: number;
  text: string;
  dx?: number;
  dy?: number;
  leader?: boolean;
  anchor?: "start" | "middle" | "end";
  /** Optional text rotation in degrees (e.g. diagonal "주계열" label) */
  rotate?: number;
  voice?: KiceFontVoice;
}

export interface KiceArrowAnnotation {
  kind: "arrow";
  x1: number | string;
  y1: number;
  x2: number | string;
  y2: number;
  label?: string;
  labelOffset?: [number, number];
  startDot?: boolean;
  endDot?: boolean;
  startLabel?: string;
  startLabelOffset?: [number, number];
  endLabel?: string;
  endLabelOffset?: [number, number];
  strokeWidth?: number;
  color?: string;
  voice?: KiceFontVoice;
}

export interface KiceSpanAnnotation {
  kind: "span";
  from: number | string;
  to: number | string;
  /** Axis orientation of the span bar: "horizontal" (default, along X) or "vertical" (along Y, e.g. atmospheric layers) */
  orientation?: "horizontal" | "vertical";
  /** Data Y coordinate for horizontal span (or data X for vertical span); omit to anchor via `position` */
  y?: number;
  /** Data X coordinate for vertical span; omit to anchor via `position` ("right" | "left") */
  x?: number;
  /** Anchor relative to plot edge when coordinate is omitted (default "top" for horizontal, "right" for vertical) */
  position?: "top" | "bottom" | "left" | "right";
  /** Pixel offset from anchor coordinate or plot edge */
  offset?: number;
  /** Interval label (e.g. "2*t*_0", "Ⅰ", "해양 지각", "L_1") */
  label?: string;
  /** Label placement relative to the span bar (default "above" for horizontal, "right" for vertical) */
  labelPosition?: "above" | "below" | "middle" | "left" | "right";
  /** Arrowhead style: "both" (|← →|), "inward" (→| |←), or "none" */
  arrows?: "both" | "inward" | "none";
  /** Draw dashed guide lines from span endpoints to axis or `guideToY`/`guideToX` */
  guides?: boolean;
  /** Data Y coordinate where horizontal span guides end (defaults to X-axis) */
  guideToY?: number;
  /** Data X coordinate where vertical span guides end (defaults to Y-axis) */
  guideToX?: number;
  /** Draw crisp end-cap ticks at `from` and `to` */
  endCaps?: boolean;
  voice?: KiceFontVoice;
}

export interface KiceEventAnnotation {
  kind: "event";
  /** Data x position of the event along the horizontal axis */
  x: number | string;
  /** Event label placed beyond the arrow tail (e.g. "t_1", "X 주사", "A") */
  label?: string;
  /** Place arrow below the X-axis pointing up (default "bottom") or above plot pointing down ("top") */
  position?: "bottom" | "top";
  /** Extra outward pixel offset from the axis (useful when placed below X tick labels) */
  offset?: number;
  /** Draw dashed vertical guideline across plot at this x */
  guide?: boolean;
  /** Optional data Y end for dashed guideline */
  guideToY?: number;
  voice?: KiceFontVoice;
}

export type KiceAnnotation =
  | KiceDropLineAnnotation
  | KiceReferenceLineAnnotation
  | KiceBandAnnotation
  | KiceTextAnnotation
  | KiceArrowAnnotation
  | KiceSpanAnnotation
  | KiceEventAnnotation;

export interface KiceBaseSpec {
  /** Chart width in CSS/SVG px (default 440) */
  width?: number;
  /** Chart height in CSS/SVG px (auto-sized from content/margins if omitted) */
  height?: number;
  /** Theme preset or partial token override */
  theme?: KiceThemePreset | Partial<KiceTheme>;
  /** Title shown centered above chart (e.g. "〈작물별 재배 면적〉") */
  title?: string;
  /** Font voice for title (default "gothic" for KICE 〈...〉 headers) */
  titleVoice?: KiceFontVoice;
  /** Sub-figure caption centered below chart (e.g. "(가)", "(나)") */
  caption?: string;
  /** Korean voice of the bottom caption (default: serif for panel identifiers). */
  captionVoice?: KiceFontVoice;
  /** Boxed unit badge placed at bottom-right / corner (e.g. "단위: %") */
  unitBox?: string;
  /** Left-aligned footnotes at bottom (e.g. ["* 기후 값 차이 = A지역 - B지역"]) */
  footnotes?: string[];
  /** Font voice for footnotes (default "gothic") */
  footnoteVoice?: KiceFontVoice;
  /** Left-aligned bottom metadata note (e.g. "(2020)") */
  leftNote?: string;
  /** Right-aligned source attribution (e.g. "(기상청)", "(통계청)") */
  source?: string;
  /** Korean voice of the source attribution (default: serif). */
  sourceVoice?: KiceFontVoice;
  /** Frame style: "box" (4-sided closed), "axes" (L-shaped with arrows), "none" */
  frame?: KiceFrameStyle;
  /** Legend configuration */
  legend?: KiceLegendSpec;
  /** Additional annotations (drop-lines, reference lines, shaded bands, callouts) */
  annotations?: KiceAnnotation[];
  /** Outer SVG padding (default 14) */
  padding?: number;
}

// ---------------------------------------------------------------------------
// 1. kice-combo: Dual-axis Bar + Line / Bar + Point (기후 그래프, 막대·선/점 복합)
// ---------------------------------------------------------------------------
export interface KiceComboBarSeries {
  label: string;
  values: (number | null)[];
  axis?: "y" | "y2";
  fill?: KiceFillStyle | string;
}

export interface KiceComboLineSeries {
  label: string;
  values: (number | null)[];
  axis?: "y" | "y2";
  lineStyle?: KiceLineStyle;
  marker?: KiceMarkerShape;
  markerRadius?: number;
  /** Center this series over a particular bar series (zero-based); default: category center. */
  alignToBar?: number;
  /** If true, draw markers only without connecting line (막대·점 복합 그래프) */
  pointsOnly?: boolean;
}

export interface KiceComboSpec extends KiceBaseSpec {
  /** Fixed bounds of the shared plot; both numeric axes use this rectangle. */
  plotRect?: { x: number; y: number; w: number; h: number };
  type: "kice-combo";
  categories: string[];
  bars: KiceComboBarSeries[];
  lines: KiceComboLineSeries[];
  xAxis?: KiceAxisSpec;
  yAxis?: KiceAxisSpec;
  y2Axis?: KiceAxisSpec;
  /** Group by series (default), or stack supplied amounts separately by axis and sign.
   * For composition charts supply percentage shares; no implicit normalization. */
  barLayout?: "grouped" | "stacked";
  /** Labeled arrows below the axis between category centers (e.g. A 기간, B 기간). */
  periods?: { from: string; to: string; label: string }[];
  /** Short boundary ticks rather than full-height categoryDividers. */
  categorySeparators?: boolean;
  /** One horizontal break across the plot. domain is in y units; for a second
   * scale supply y2Domain in its units (both axes must run the same direction). */
  valueBreak?: KiceBarValueBreak & { y2Domain?: [number, number] };
  /** Bar group width as a fraction of the category step (default 0.62). */
  barWidthRatio?: number;
  /** Draw emphasized horizontal zero baseline across plot (default true when negative values exist) */
  zeroLine?: boolean;
  /** Draw vertical full-height divider lines between categories (e.g. 범주별 점 비교 A | B) */
  categoryDividers?: boolean;
}

// ---------------------------------------------------------------------------
// 2. kice-bar: 범주 비교 막대 + 누적 막대·구성비 띠
// ---------------------------------------------------------------------------
/** Omit a numeric interval with a double-wave paper break across the bars. */
export interface KiceBarValueBreak {
  domain: [number, number];
  /** Break center as a fraction of plot length measured from the numeric minimum. */
  at: number;
  gap?: number;
  waveLength?: number;
  amplitude?: number;
}

export interface KiceBarSeries {
  label: string;
  /** One measurement per category; null leaves a gap, distinct from a measured zero. */
  values: (number | null)[];
  fill?: KiceFillStyle | string;
  /** Category-indexed fill overrides; null/missing uses the series fill. Does not change the legend. */
  fills?: (KiceFillStyle | string | null)[];
  /** Category-indexed rich text (\n for a line break), even without showValues. Empty hides; null/missing uses showValues. */
  labels?: (string | null)[];
}

export interface KiceBarSpec extends KiceBaseSpec {
  /** Exact plot in SVG pixels, before stroke snapping. Set width/height for an exact canvas. */
  plotRect?: { x: number; y: number; w: number; h: number };
  /** Keep only the bar baseline, value ruler(s), or no axis lines. Category labels remain. */
  axisMode?: "baseline" | "value" | "none";
  /** Band centers measured from the plot's left/top edge, and band width before barWidthRatio (px). */
  categoryBand?: { centers?: number[]; width?: number };
  /** Printed names in category order, e.g. repeated years for distinct category keys. */
  categoryLabels?: string[];
  /** Distance in px from the bottom axis to the first label center, or from the left axis to the label edge. */
  categoryLabelOffset?: number;
  /** Category tick placement. Boundary ticks fall halfway between adjacent category centers. */
  categoryTicks?: "center" | "boundary" | "none";
  /** Short bracket under each vertical bar group. */
  categoryBrackets?: boolean;
  /** Full plot-length separator between adjacent categories. */
  categoryDividers?: boolean;
  /** Label spanning inclusive category indices, above vertical bars or to the left of horizontal bars. */
  categoryGroups?: { first: number; last: number; label: string; divider?: boolean }[];
  /** Independent upper scale for horizontal bars; domain defaults to [0, 100]. */
  x2Axis?: KiceAxisSpec;
  type: "kice-bar";
  categories: string[];
  series: KiceBarSeries[];
  orientation?: "vertical" | "horizontal";
  layout?: "grouped" | "stacked" | "percent";
  valueBreak?: KiceBarValueBreak & {
    /** Mark only the value spine and crossing bars instead of the full plot. */
    local?: boolean;
  };
  legend?: KiceMeasuredLegendSpec;
  xAxis?: KiceAxisSpec;
  yAxis?: KiceAxisSpec;
  /** Show value labels on/inside bars */
  showValues?: boolean;
  /** Defaults to outside the tip for grouped bars, centered inside for stacks. */
  labelPosition?: "inside" | "outside";
  /** Space in SVG pixels between series within a group (default 2; 0 makes bars touch). */
  groupGap?: number;
  /** Dashed lines between matching internal boundaries of adjacent stacks; ignored for grouped bars. */
  stackConnectors?: boolean;
  /** Bar width ratio within category band (default 1) */
  barWidthRatio?: number;
  /** Draw vertical category ticks along bottom / horizontal separators */
  categorySeparators?: boolean;
}

// ---------------------------------------------------------------------------
// 3. kice-line: 시계열·계열 비교선 / 함수·관계 곡선 / 구간별 직선 / 계단형 / 연직 분포선
// ---------------------------------------------------------------------------
export type KiceLineSegmentKind =
  | "linear"
  | "smooth"
  | "sigmoid"
  | "quad"
  | "cubic"
  | "step-after"
  | "step-before"
  | "jump-dashed"
  | "jump-solid";

export interface KiceXYPoint {
  x: number;
  y: number;
  label?: string;
  /** Per-segment connection mode from the previous point to this point (overrides series `curve`) */
  segment?: KiceLineSegmentKind;
  /** Data-space control point 1 for `segment: "quad" | "cubic"` */
  cp1?: [number, number];
  /** Data-space control point 2 for `segment: "cubic"` */
  cp2?: [number, number];
  /** Optional per-point marker override (e.g. filled/open circle at kink or jump endpoint) */
  marker?: KiceMarkerShape;
  /** Optional offset [dx, dy] for vertex label */
  labelOffset?: [number, number];
}

export interface KiceWaveConfig {
  /** Domain start X */
  from: number;
  /** Domain end X */
  to: number;
  /** Wave amplitude (half peak-to-trough height) */
  amplitude: number;
  /** Spatial wavelength or temporal period */
  period: number;
  /** Horizontal phase shift x0 where wave = offset + A * f(2π(x - phase)/period). Default 0 */
  phase?: number;
  /** Vertical baseline offset. Default 0 */
  offset?: number;
  /** Waveform function: "sin" (default), "cos", or "sin2" (intensity / kinetic energy) */
  kind?: "sin" | "cos" | "sin2";
  /** Optional smooth envelope modulation period (for spring/neap tidal beats) */
  beatPeriod?: number;
  /** Minimum envelope ratio when beatPeriod is set (default 0.35) */
  beatMin?: number;
  /** Sampling resolution (default 96) */
  samples?: number;
}

export interface KiceLineSeries {
  label: string;
  /** Numeric [x, y] pairs, rich KiceXYPoint objects, or null to create a clean discontinuity gap. Optional when `wave` is supplied. */
  points?: ([number, number] | KiceXYPoint | null)[];
  /** Optional parametric periodic waveform specification (파형·주기 곡선); overrides or generates `points` cleanly */
  wave?: KiceWaveConfig;
  /** Target Y axis when chart defines a dual `y2Axis` (default "y") */
  axis?: "y" | "y2";
  /** Target X axis when chart defines a dual `x2Axis` (default "x"; e.g. depth profiles with top temperature + bottom oxygen axes) */
  xAxis?: "x" | "x2";
  lineStyle?: KiceLineStyle;
  strokeWidth?: number;
  /** Optional stroke color override (e.g. "#666666" for secondary curves) */
  strokeColor?: string;
  /** Stroke linejoin for piecewise corners (default "miter" for linear, "round" for smooth) */
  lineJoin?: "miter" | "round" | "bevel";
  marker?: KiceMarkerShape;
  markerRadius?: number;
  /** Curve interpolation: "linear" (default), "smooth", "sigmoid", "step-after", "step-before", "step-open" */
  curve?: "linear" | "smooth" | "sigmoid" | "step-after" | "step-before" | "step-open";
  /** Draw arrowhead at the final point of the curve (e.g. stellar evolutionary track) */
  arrowEnd?: boolean;
  /** Place direct label at the end (or start) of the curve, e.g. "Ⅰ", "Ⅱ", "A" */
  directLabel?: "end" | "start" | false;
  /** Fine-tune direct label offset [dx, dy] in px */
  directLabelOffset?: [number, number];
  /** Anchor override for directLabel */
  directLabelAnchor?: "start" | "middle" | "end";
  /** Korean voice override for directLabel */
  directLabelVoice?: KiceFontVoice;
  /** Optional highlighted milestone dots along the curve (e.g. A_0, A_1, A_2) */
  milestones?: KiceScatterPoint[];
  /** Optional area fill under curve (to baseline) */
  areaFill?: KiceFillStyle | string;
  areaOpacity?: number;
  /** Data Y baseline for area fill (defaults to X-axis / 0 when crossZero or plot bottom) */
  areaBaseY?: number;
  /** Optional centered label inside the shaded area (e.g. "6 N·s", "2*S*") */
  areaLabel?: string;
  /** Fine-tune [dx, dy] offset in px for areaLabel */
  areaLabelOffset?: [number, number];
}

export interface KiceBoxAxisIndicators {
  /** Vertical text + directional arrow beside left box edge (e.g. { label: "연령", direction: "down" }) */
  left?: { label: string; direction: "up" | "down"; voice?: KiceFontVoice };
  /** Horizontal text + directional arrow below bottom box edge (e.g. { label: "거리", direction: "right" }) */
  bottom?: { label: string; direction: "left" | "right"; voice?: KiceFontVoice };
  /** Optional corner markers above left and right edges of box (e.g. ["X", "Y"]) */
  topCorners?: [string, string];
}

export interface KiceLineSpec extends KiceBaseSpec {
  type: "kice-line";
  /** Exact plot rectangle in SVG px for measured reproductions */
  plotRect?: { x: number; y: number; w: number; h: number };
  series: KiceLineSeries[];
  /** Optional categorical X-axis labels (maps index 0..n-1) */
  categories?: string[];
  xAxis?: KiceAxisSpec;
  /** Optional secondary X-axis (placed opposite `xAxis`, e.g. bottom oxygen axis paired with top temperature axis) */
  x2Axis?: KiceAxisSpec;
  yAxis?: KiceAxisSpec;
  y2Axis?: KiceAxisSpec;
  /** Interactive hover crosshair orientation ("x" for standard charts, "y" for vertical depth/altitude profiles). Auto-detected when omitted. */
  hoverAxis?: "x" | "y";
  legend?: KiceMeasuredLegendSpec;
  /** Clamp dashed gridlines to specific data bounds so open-axis grids stop cleanly before arrow tips */
  gridBounds?: { xMin?: number; xMax?: number; yMin?: number; yMax?: number };
  /** Optional boxed-frame directional axis indicators (e.g. Earth Science age/distance profiles) */
  axisIndicators?: KiceBoxAxisIndicators;
}

// ---------------------------------------------------------------------------
// 4. kice-scatter: 산점도·좌표 표지 + 크기 기호 산점도 + 변화 경로
// ---------------------------------------------------------------------------
export interface KiceScatterPoint {
  x: number;
  y: number;
  /** Optional third numeric variable mapped to circle radius (크기 기호 산점도) */
  size?: number;
  label?: string;
  /** Optional manual label offset [dx, dy] */
  labelOffset?: [number, number];
  /** Draw thin leader line from point to label */
  leader?: boolean;
  /** Optional Korean font voice for this point's label */
  voice?: KiceFontVoice;
  /** Quadratic curve sag (px perpendicular to outgoing segment) for P–V isotherms/cycles */
  curveBulge?: number;
  marker?: KiceMarkerShape;
  fill?: KiceFillStyle | string;
}

export interface KiceScatterSeries {
  label?: string;
  points: KiceScatterPoint[];
  marker?: KiceMarkerShape;
  markerRadius?: number;
  fill?: KiceFillStyle | string;
  /** Optional stroke color override for markers and connecting lines */
  strokeColor?: string;
  /** Optional stroke width override for connecting lines */
  strokeWidth?: number;
  /** Connect points sequentially (두 변수 좌표의 변화 경로 / 상태 경로·순환선) */
  connect?: boolean;
  /** Draw direction arrowheads on connected segments */
  connectArrows?: boolean;
  /** Close loop from last point back to first (상태 경로·순환선) */
  closed?: boolean;
  lineStyle?: KiceLineStyle;
  /** Whether points in this series participate in hover/keyboard focus (default true; set false for dense background star clouds) */
  interactive?: boolean;
}

export interface KiceSizeLegendSpec {
  title: string;
  values: number[];
  position?: "right" | "top-right" | "bottom-right";
}

export interface KiceScatterSpec extends KiceBaseSpec {
  type: "kice-scatter";
  /** Exact plot rectangle in SVG px for measured reproductions */
  plotRect?: { x: number; y: number; w: number; h: number };
  series: KiceScatterSeries[];
  xAxis?: KiceAxisSpec;
  yAxis?: KiceAxisSpec;
  y2Axis?: KiceAxisSpec;
  legend?: KiceMeasuredLegendSpec;
  /** Clamp dashed gridlines to specific data bounds so open-axis grids stop cleanly before arrow tips */
  gridBounds?: { xMin?: number; xMax?: number; yMin?: number; yMax?: number };
  /** Min/max bubble radius [rMin, rMax] when `size` is used (default [6, 18]) */
  sizeRange?: [number, number];
  /** Optional nested concentric circle size legend box (크기 기호 산점도) */
  sizeLegend?: KiceSizeLegendSpec;
}

// ---------------------------------------------------------------------------
// 5. kice-pyramid: 좌우 대칭 막대·인구 피라미드
// ---------------------------------------------------------------------------
export interface KicePyramidRow {
  /** Age band or category label (e.g. "0", "20", "40" or numeric age floor) */
  label: string;
  /** Numeric tick value for axis positioning (optional, defaults to index) */
  yValue?: number;
  /** Shared fill for this row's mirrored pair (overrides the side fills). */
  fill?: KiceFillStyle | string;
  left: number;
  right: number;
}

export interface KicePyramidPanel {
  title?: string;
  rows: KicePyramidRow[];
}

export interface KicePyramidSpec extends KiceBaseSpec {
  type: "kice-pyramid";
  /** Default: bottom-up, touching age bands. Categorical pairs are spaced top-down,
   * with a central label gutter and values printed at the outer tips. */
  layout?: "population" | "categorical";
  /** Suffix printed on categorical values, e.g. "%". */
  valueSuffix?: string;
  /** Single pyramid rows OR multiple side-by-side panels */
  rows?: KicePyramidRow[];
  panels?: KicePyramidPanel[];
  leftLabel?: string;
  rightLabel?: string;
  leftFill?: KiceFillStyle | string;
  rightFill?: KiceFillStyle | string;
  yUnit?: string;
  xUnit?: string;
  /** Max x extent on each side (default auto-rounded nicely) */
  maxValue?: number;
  /** X-axis tick step on each side (e.g. 4 -> 12, 8, 4, 0, 4, 8, 12) */
  xStep?: number;
  /** Y-axis major tick labels (e.g. [0, 20, 40, 60, 80]) */
  yTicks?: number[];
  /** Y-axis max value (e.g. 90 for 85~90세) */
  yMax?: number;
}

// ---------------------------------------------------------------------------
// 6. kice-pie: 구성비 원·도넛 그래프 + 이중 원그래프
// ---------------------------------------------------------------------------
/** SVG pixel coordinate pair; positive y points down. */
export type PiePoint = [number, number];
export interface KicePieSlice {
  label: string;
  value: number;
  /** Printed lines, including standalone $TeX$; empty string suppresses the label. */
  displayValue?: string;
  fill?: KiceFillStyle | string;
  outside?: boolean;
  labelAt?: PiePoint;
  anchor?: "start" | "middle" | "end";
  /** Optional polyline vertices relative to the center; [] disables the automatic leader. */
  leader?: PiePoint[];
  labelColor?: string;
  /** Override the Korean voice of this slice, inside or outside the ring. */
  labelVoice?: KiceFontVoice;
  halo?: boolean;
  /** Distance in pixels to pull the slice along its angle bisector. */
  explode?: number;
}

/** One independently editable pie, or a pair of concentric data rings. */
export interface KicePiePlot {
  slices: KicePieSlice[];
  outerSlices?: KicePieSlice[];
  center?: PiePoint;
  radius?: number;
  innerRadiusRatio?: number;
  /** Outer radius of the primary ring divided by the entire pie radius. */
  ringBoundaryRatio?: number;
  centerLabel?: string;
  startAngle?: number;
  /** Number of equally spaced inward marks on the perimeter, independent of slice boundaries. */
  divisions?: number;
  outlineWidth?: number;
  depth?: number;
  heading?: string;
  /** Distance between the rim and heading center in pixels. */
  headingGap?: number;
  /** Choice marker to the upper left of the pie. */
  tag?: string;
  below?: string;
}

/** Measured multi-pie plates share document chrome, a legend and a coordinate space. */
interface KicePieDocument extends KiceBaseSpec {
  type: "kice-pie";
  showValues?: boolean;
  /** Korean text voices by role, shared across plots. Numbers, math and enclosed symbols keep their own fonts. */
  labelVoices?: Partial<Record<"slice" | "center" | "heading" | "below", KiceFontVoice>>;
  /** Table/panel divider segments in canvas coordinates, independent of sector boundaries. */
  rules?: { from: PiePoint; to: PiePoint }[];
  legend?: KiceMeasuredLegendSpec;
}

/** Original single-pie API; `slices` remains required and directly accessible. */
export interface KicePieSpec extends KicePieDocument, KicePiePlot {}

export interface KicePiePlateSpec extends KicePieDocument {
  plots: KicePiePlot[];
}

// ---------------------------------------------------------------------------
// 7. kice-phase: 상평형·상 경계 (Phase diagram: T vs P)
// ---------------------------------------------------------------------------
export interface KicePhaseCurve {
  label?: string;
  points: [number, number][];
  lineStyle?: KiceLineStyle;
  strokeWidth?: number;
}

export interface KicePhaseRegionLabel {
  text: string;
  x: number;
  y: number;
  voice?: KiceFontVoice;
}

export interface KicePhaseSpec extends KiceBaseSpec {
  type: "kice-phase";
  xAxis?: KiceAxisSpec;
  yAxis?: KiceAxisSpec;
  /** Phase boundary curves (sublimation, fusion, vaporization, etc.) */
  curves: KicePhaseCurve[];
  /** Phase region names placed in data coordinates (e.g. 고체, 액체, 기체) */
  regions?: KicePhaseRegionLabel[];
  /** Highlighted points (triple point, critical point, state points A/B/C) */
  points?: KiceScatterPoint[];
}

// ---------------------------------------------------------------------------
// 8. kice-energy-level: 에너지 준위·전이 (Bohr atom / quantum levels)
// ---------------------------------------------------------------------------
export interface KiceEnergyLevelItem {
  /** Unique level id (e.g. "1", "2", "3", "4") */
  id: string;
  /** Numeric energy value (e.g. -1, -0.25, -0.111, -0.0625) */
  energy: number;
  /** Right-side label (e.g. "*n*=1", "*n*=2") */
  rightLabel?: string;
  /** Left-side label — plain text OR structured fraction { sign, num, den, suffix } */
  leftLabel?: string | { sign?: string; num: string; den: string; suffix?: string };
}

export interface KiceEnergyTransition {
  from: string;
  to: string;
  label?: string;
  /** Relative horizontal position along the level bar (0..1) */
  xPos?: number;
  /** Label side relative to arrow (default "right") */
  labelSide?: "left" | "right";
  /** Draw outgoing sinusoidal photon arrow beside the transition (e.g. ⇝ f_a) */
  wavy?: boolean;
}

export interface KiceEnergyLevelSpec extends KiceBaseSpec {
  type: "kice-energy-level";
  axisLabel?: string;
  /** Optional energy unit shown in interactive ΔE tooltips (e.g. "eV", "*E*_0") */
  energyUnit?: string;
  levels: KiceEnergyLevelItem[];
  transitions: KiceEnergyTransition[];
  /** Vertical spacing mode: "proportional" (exact energy) or "compressed" (gentle power compression for tight n=3,4) */
  spacing?: "proportional" | "compressed";
}

// ---------------------------------------------------------------------------
// 9. kice-polar: 방사축·극좌표 그래프 (Radar polygon & radial concentric circles)
// ---------------------------------------------------------------------------
export interface KicePolarSeries {
  label: string;
  /** Values per axis (0..maxValue) — equal values draw a clean concentric circle when `shape: "circle"` */
  values: number[];
  lineStyle?: KiceLineStyle;
  shape?: "polygon" | "circle";
  fill?: KiceFillStyle | string;
  fillOpacity?: number;
  marker?: KiceMarkerShape;
}

export interface KicePolarPanel {
  badge?: string;
  series: KicePolarSeries[];
}

export interface KicePolarSpec extends KiceBaseSpec {
  type: "kice-polar";
  axes: string[];
  /** Single chart series OR multiple choice panels (①②③④⑤) */
  series?: KicePolarSeries[];
  panels?: KicePolarPanel[];
  columns?: number;
  maxValue?: number;
  centerLabel?: string;
  outerEndLabel?: string;
  /** Draw radial axes as outward arrows (default true) */
  axisArrows?: boolean;
  /** Number of concentric reference rings (0 for clean KICE 3-axis diagram) */
  rings?: number;
}

// ---------------------------------------------------------------------------
// 10. kice-contour: 변수 평면의 등치선 (2D scalar grid Marching Squares or explicit isolines)
// ---------------------------------------------------------------------------
export interface KiceContourLine {
  level: number;
  /** Polylines in data coordinates [[x, y], ...] */
  paths: [number, number][][];
  lineStyle?: KiceLineStyle;
  strokeWidth?: number;
  label?: string;
}

export interface KiceContourSpec extends KiceBaseSpec {
  type: "kice-contour";
  xAxis?: KiceAxisSpec;
  yAxis?: KiceAxisSpec;
  /** Either explicit contour polylines OR a 2D regular grid for zero-dep Marching Squares extraction */
  contours?: KiceContourLine[];
  grid?: {
    xValues: number[];
    yValues: number[];
    /** z[yi][xi] */
    z: number[][];
    levels: number[];
  };
  /** Optional right-margin labels (e.g. "A", "B" aligned to bands) */
  rightLabels?: { y: number; text: string }[];
}

// ---------------------------------------------------------------------------
// 11. kice-ts-diagram: 수온·염분도 (T-S diagram with seawater isopycnals)
// ---------------------------------------------------------------------------
export interface KiceTSDiagramSpec extends KiceBaseSpec {
  type: "kice-ts-diagram";
  xAxis?: KiceAxisSpec;
  yAxis?: KiceAxisSpec;
  /** Seawater sigma-t isopycnal levels (kg/m³ - 1000, e.g. [20, 21, ..., 28]). Auto-generated if omitted */
  isopycnals?: number[];
  /** Optional label for an isopycnal curve (e.g. "등밀도선") */
  isopycnalLabel?: { text: string; x: number; y: number; dx?: number; dy?: number };
  series: KiceScatterSeries[];
}

// ---------------------------------------------------------------------------
// 12. kice-wind-barb: 풍향·풍속 관측 시계열 (WMO/KMA wind barb cards or timeline)
// ---------------------------------------------------------------------------
export interface KiceWindObservation {
  time: string;
  /** Meteorological wind direction in degrees (0 = N, 90 = E, 180 = S, 270 = W — direction wind blows FROM) */
  directionDeg: number;
  /** Wind speed in m/s (default) or knots */
  speed: number;
  /** Cloud cover fraction 0..1 (default 1 = filled black circle) */
  cloudCover?: number;
  /** Optional corner compass/station mark (default true) */
  compass?: boolean;
}

export interface KiceWindBarbSpec extends KiceBaseSpec {
  type: "kice-wind-barb";
  observations: KiceWindObservation[];
  /** Unit of speed values: "m/s" (KMA: short=2.5, long=5, flag=25) or "kt" (WMO: 5, 10, 50) */
  speedUnit?: "m/s" | "kt";
}

// ---------------------------------------------------------------------------
// 13. kice-spectrum: 스펙트럼선 위치 (Emission & Absorption line strips)
// ---------------------------------------------------------------------------
export interface KiceSpectrumStrip {
  label?: string;
  kind: "emission" | "absorption";
  /** Wavelength positions of spectral lines */
  lines: { value: number; width?: number; badge?: string; label?: string }[];
}

export interface KiceSpectrumSpec extends KiceBaseSpec {
  type: "kice-spectrum";
  domain: [number, number];
  ticks?: number[];
  axisLabel?: string;
  strips: KiceSpectrumStrip[];
  /** Dashed vertical connectors aligning matching wavelengths across strips */
  connectors?: { value: number; fromStrip?: number; toStrip?: number }[];
}

// ---------------------------------------------------------------------------
// 14. kice-number-line: 단일 수치축·구간 표지 (1D linear/log axis + interval bands)
// ---------------------------------------------------------------------------
export interface KiceNumberLineBand {
  label: string;
  from: number;
  to: number;
  /** Stacking tier above axis: 0 = lower tier, 1 = upper tier */
  row?: number;
  /** Optional dashed zoom/bracket connectors down to [zoomFrom, zoomTo] on axis */
  zoomRange?: [number, number];
}

export interface KiceNumberLineSpec extends KiceBaseSpec {
  type: "kice-number-line";
  domain: [number, number];
  scale?: "linear" | "log";
  ticks: (number | KiceTickSpec)[];
  minorTicks?: number[];
  axisLabel?: string;
  bands: KiceNumberLineBand[];
}

// ---------------------------------------------------------------------------
// 15. kice-reaction-path: 반응 경로·에너지 장벽 (Enthalpy / Activation energy)
// ---------------------------------------------------------------------------
export interface KiceReactionCurve {
  reactantEnergy: number;
  peakEnergy: number;
  productEnergy: number;
  lineStyle?: KiceLineStyle;
  label?: string;
}

export interface KiceReactionPathSpec extends KiceBaseSpec {
  type: "kice-reaction-path";
  yLabel?: string;
  xLabel?: string;
  reactantLabel: string;
  productLabel: string;
  curves: KiceReactionCurve[];
  /** Optional vertical dimension arrows (e.g. E_a, ΔH) */
  dimensions?: {
    fromEnergy: number;
    toEnergy: number;
    label: string;
    xPos?: number;
  }[];
}

// ---------------------------------------------------------------------------
// 16. kice-ternary: 입체 좌표·세 지표 비교 (3D oblique cube OR equilateral ternary triangle)
// ---------------------------------------------------------------------------
export interface KiceTernaryPoint {
  label: string;
  /** Normalized 0..1 coordinates [x, y, z] for cube, OR [a, b, c] proportions for triangle */
  coords: [number, number, number];
  labelOffset?: [number, number];
}

export interface KiceTernarySpec extends KiceBaseSpec {
  type: "kice-ternary";
  mode?: "cube" | "triangle";
  /** [rightAxis, upAxis, frontAxis] for cube OR [topVertex, bottomLeftVertex, bottomRightVertex] for triangle */
  axes: [string, string, string];
  originLabel?: string;
  highLabel?: string;
  points: KiceTernaryPoint[];
  /** Draw wireframe projection cube/edges for cube mode (default true) */
  showGuideBox?: boolean;
}

// ---------------------------------------------------------------------------
// 17. kice-area: 누적 면적 그래프 (Stacked / 100% composition area)
// ---------------------------------------------------------------------------
export interface KiceAreaSeries {
  label: string;
  points: ([number, number] | KiceXYPoint)[];
  fill?: KiceFillStyle | string;
  lineStyle?: KiceLineStyle;
  strokeWidth?: number;
  /** Optional highlighted point dots with labels (e.g. A, B, C) */
  markers?: { x: number; y: number; label?: string; labelOffset?: [number, number] }[];
}

export interface KiceAreaSpec extends KiceBaseSpec {
  type: "kice-area";
  stacked?: boolean;
  percent?: boolean;
  series: KiceAreaSeries[];
  xAxis?: KiceAxisSpec;
  yAxis?: KiceAxisSpec;
}

// ---------------------------------------------------------------------------
// 18. kice-energy-band: 에너지띠·띠 간격 (Conduction & Valence bands)
// ---------------------------------------------------------------------------
export interface KiceEnergyBandColumn {
  label: string;
  valence: [number, number];
  conduction: [number, number];
  electrons?: number;
  holes?: number;
  /** Recombination transition arrow + optional wavy photon label */
  transition?: { direction: "down" | "up"; photonLabel?: string };
}

export interface KiceEnergyBandSpec extends KiceBaseSpec {
  type: "kice-energy-band";
  axisLabel?: string;
  domain?: [number, number];
  levels?: KiceTickSpec[];
  columns: KiceEnergyBandColumn[];
  conductionLabel?: string;
  valenceLabel?: string;
  electronLabel?: string;
  holeLabel?: string;
}

// ---------------------------------------------------------------------------
// 19. kice-elevation-zone: 단면 위 고도별 분포대 (Mountain cross-section altitude zones)
// ---------------------------------------------------------------------------
export interface KiceElevationZoneBand {
  label: string;
  /** Altitude top on left (north) slope and right (south) slope (0..100) */
  leftTop: number;
  rightTop: number;
  fill?: KiceFillStyle | string;
  outside?: boolean;
}

export interface KiceElevationZoneSpec extends KiceBaseSpec {
  type: "kice-elevation-zone";
  yLabel?: string;
  leftEndLabel?: string;
  rightEndLabel?: string;
  zones: KiceElevationZoneBand[];
}

// ---------------------------------------------------------------------------
// 20. kice-treemap: 비례 면적 분할도 (Squarified proportional area chart)
// ---------------------------------------------------------------------------
export interface KiceTreemapItem {
  label: string;
  value: number;
  fill?: KiceFillStyle | string;
}

export interface KiceTreemapPanel {
  title?: string;
  items: KiceTreemapItem[];
}

export interface KiceTreemapSpec extends KiceBaseSpec {
  type: "kice-treemap";
  items?: KiceTreemapItem[];
  panels?: KiceTreemapPanel[];
  gap?: number;
}

// ---------------------------------------------------------------------------
// 21. kice-polarity-strip: 연령축 줄무늬 구간 (Geomagnetic polarity strip + age-distance plot)
// ---------------------------------------------------------------------------
export interface KicePolarityInterval {
  from: number;
  to: number;
  normal: boolean;
}

export interface KicePolarityStripSpec extends KiceBaseSpec {
  type: "kice-polarity-strip";
  xAxis?: KiceAxisSpec;
  yAxis?: KiceAxisSpec;
  series: KiceLineSeries[];
  /** Synchronized vertical geomagnetic polarity intervals along Y age axis */
  polarity: KicePolarityInterval[];
  stripLabel?: string;
  /** Vertical highlight bands with top circled badges (e.g. ㉠, ㉡) */
  highlights?: { x: number; width?: number; badge?: string }[];
  /** Horizontal dashed age span with double-headed arrow (e.g. ⓐ) */
  ageSpan?: { fromAge: number; toAge: number; x: number; label?: string };
}

// ---------------------------------------------------------------------------
// 22. kice-table: 평가원 자료 표 (Composable inside kice-panel alongside charts)
// ---------------------------------------------------------------------------
export interface KiceTableSpec extends KiceBaseSpec {
  type: "kice-table";
  headers: string[];
  rows: string[][];
  /** Relative column width weights (default equal / auto-measured) */
  colWidths?: number[];
  /** Row height in px (default 30) */
  rowHeight?: number;
  headerVoice?: KiceFontVoice;
  cellVoice?: KiceFontVoice;
}

// ---------------------------------------------------------------------------
// Unified Leaf & Panel Spec Unions
// ---------------------------------------------------------------------------
export type KiceLeafSpec =
  | KiceComboSpec
  | KiceBarSpec
  | KiceLineSpec
  | KiceScatterSpec
  | KicePyramidSpec
  | KicePieSpec
  | KicePiePlateSpec
  | KicePhaseSpec
  | KiceEnergyLevelSpec
  | KicePolarSpec
  | KiceContourSpec
  | KiceTSDiagramSpec
  | KiceWindBarbSpec
  | KiceSpectrumSpec
  | KiceNumberLineSpec
  | KiceReactionPathSpec
  | KiceTernarySpec
  | KiceAreaSpec
  | KiceEnergyBandSpec
  | KiceElevationZoneSpec
  | KiceTreemapSpec
  | KicePolarityStripSpec
  | KiceTableSpec;

export interface KicePanelSpec extends KiceBaseSpec {
  type: "kice-panel";
  panels: KiceLeafSpec[];
  /** Number of columns (default: panels.length) */
  columns?: number;
  /** Horizontal & vertical gap between panels (default 24) */
  gap?: number;
}

export type KiceChartSpec = KiceLeafSpec | KicePanelSpec;
