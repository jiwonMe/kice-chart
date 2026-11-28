import type { CSSProperties, ReactNode } from "react";
import type { KiceMathRenderer } from "../core/math";
import type { KiceLineStyle, KiceMarkerShape } from "../core/patterns";
import type { KiceFontVoice } from "../core/theme";
import type { KiceAxisTitleRenderer } from "../spec/types";
import type { EasingName } from "./motion";

export interface KiceChartEvent {
  /** Position in the chart's interactive element order */
  index: number;
  /** Stable key for the mark */
  key: string;
  /** Category key or row identifier */
  category: string;
  /** Display label for the category/row */
  label: string;
  /** Series label (if applicable) */
  series?: string;
  /** Series index (if applicable) */
  seriesIndex?: number;
  /** Category or row index */
  categoryIndex?: number;
  /** Raw numeric value */
  value: number | null;
  /** Computed display value (e.g. percentage in percent-stacked bars) */
  displayValue?: number | null;
  /** Formatted string representation */
  formatted: string;
}

export interface KiceTooltipRow {
  label?: string;
  value: ReactNode;
  /** Korean font voice for label (defaults to "gothic", matching SVG legends) */
  labelVoice?: KiceFontVoice;
  /** Korean font voice for value text (defaults to theme.defaultVoice) */
  valueVoice?: KiceFontVoice;
  /** SVG fill (hex color or url(#pattern-id)) rendered as a crisp KICE swatch */
  fill?: string;
  /** Optional line style when the row represents a line series */
  lineStyle?: KiceLineStyle;
  /** Optional marker shape when the row represents a line/point series */
  marker?: KiceMarkerShape;
  /** Emphasize this row (e.g. the directly hovered series) */
  strong?: boolean;
}

export interface KiceTooltipData {
  /** SVG X coordinate of anchor point */
  x: number;
  /** SVG Y coordinate of anchor point */
  y: number;
  /** Tooltip heading (usually the category / row label) */
  title: string;
  /** Korean font voice for heading (matches chart category axis voice) */
  titleVoice?: KiceFontVoice;
  /** Optional subtitle (e.g. panel title in multi-panel pyramids) */
  subtitle?: string;
  /** Korean font voice for subtitle */
  subtitleVoice?: KiceFontVoice;
  rows: KiceTooltipRow[];
}

export interface KiceAnimationProps {
  /** Enable entrance and data-update animations. Default true */
  animate?: boolean;
  /** Animation duration in ms. Default 750 */
  duration?: number;
  /** Easing curve. Default "spring" */
  easing?: EasingName;
  /** Per-item entrance stagger in ms */
  stagger?: number;
  /** Replay the entrance animation whenever this value changes */
  replayKey?: string | number;
  /** "auto" follows prefers-reduced-motion; true disables motion; false forces motion. Default "auto" */
  reducedMotion?: "auto" | boolean;
  /** Start entrance animation when chart scrolls into view. Default true */
  animateOnView?: boolean;
}

export interface KiceInteractionProps {
  /** Floating tooltip on hover/focus/tap. Pass false to disable, or a render function to customize. Default true */
  tooltip?: boolean | ((event: KiceChartEvent) => ReactNode);
  /** Called when the hovered or keyboard-focused mark changes */
  onHover?: (event: KiceChartEvent | null) => void;
  /** Called when a mark is clicked or activated via Enter/Space */
  onClick?: (event: KiceChartEvent) => void;
  /** Enable hovering legend items to highlight the corresponding series. Default true */
  interactiveLegend?: boolean;
  /** Accessible label override for screen readers */
  ariaLabel?: string;
  /** Accessible description override for screen readers */
  description?: string;
}

export interface KiceBaseReactProps extends KiceAnimationProps, KiceInteractionProps {
  idPrefix?: string;
  mathRenderer?: KiceMathRenderer;
  axisTitleRenderer?: KiceAxisTitleRenderer;
  className?: string;
  style?: CSSProperties;
}
