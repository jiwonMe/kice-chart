/**
 * Animated & interactive React components for kice-chart (`kice-chart/react`).
 *
 * Bar-family charts (`kice-bar`, `kice-pyramid`, `kice-combo`) render with
 * critically damped spring entrance/update animations, hover dimming,
 * gliding KICE-swatch tooltips, interactive legends, touch support,
 * keyboard navigation, and screen-reader tables — matching ztd-charts's ergonomics
 * while preserving 100% print-faithful KICE layout geometry.
 */

import { useMemo } from "react";
import { renderKiceChart } from "./spec/render";
import type { KiceChartSpec } from "./spec/types";
import { KiceBarChart, type KiceBarChartProps } from "./react/KiceBarChart";
import { KiceComboChart, type KiceComboChartProps } from "./react/KiceComboChart";
import { KiceContourChart, type KiceContourChartProps } from "./react/KiceContourChart";
import { KiceEnergyLevelChart, type KiceEnergyLevelChartProps } from "./react/KiceEnergyLevelChart";
import { KiceLineChart, type KiceLineChartProps } from "./react/KiceLineChart";
import { hasInteractivePanelChild, KicePanelChart, type KicePanelChartProps } from "./react/KicePanelChart";
import { KicePhaseChart, type KicePhaseChartProps } from "./react/KicePhaseChart";
import { KicePieChart, type KicePieChartProps } from "./react/KicePieChart";
import { KicePolarChart, type KicePolarChartProps } from "./react/KicePolarChart";
import { KicePyramidChart, type KicePyramidChartProps } from "./react/KicePyramidChart";
import { KiceScatterChart, type KiceScatterChartProps } from "./react/KiceScatterChart";
import { KiceTSDiagramChart, type KiceTSDiagramChartProps } from "./react/KiceTSDiagramChart";
import type { KiceBaseReactProps } from "./react/types";

export { KiceBarChart, type KiceBarChartProps } from "./react/KiceBarChart";
export { KicePyramidChart, type KicePyramidChartProps } from "./react/KicePyramidChart";
export { KiceComboChart, type KiceComboChartProps } from "./react/KiceComboChart";
export { KicePieChart, type KicePieChartProps } from "./react/KicePieChart";
export { KiceLineChart, type KiceLineChartProps } from "./react/KiceLineChart";
export { KiceScatterChart, type KiceScatterChartProps } from "./react/KiceScatterChart";
export { KicePhaseChart, type KicePhaseChartProps } from "./react/KicePhaseChart";
export { KiceEnergyLevelChart, type KiceEnergyLevelChartProps } from "./react/KiceEnergyLevelChart";
export { KicePolarChart, type KicePolarChartProps } from "./react/KicePolarChart";
export { KiceTSDiagramChart, type KiceTSDiagramChartProps } from "./react/KiceTSDiagramChart";
export { KiceContourChart, type KiceContourChartProps } from "./react/KiceContourChart";
export { KicePanelChart, type KicePanelChartProps } from "./react/KicePanelChart";
export { KiceChartFrame, SR_ONLY, type KiceChartFrameProps } from "./react/KiceChartFrame";
export { useKiceChart, type KiceChartCtx, type KiceActiveVia, type KiceChartSetupDefaults } from "./react/useKiceChart";
export { useMotion, type UseMotionOptions, type MotionState } from "./react/useMotion";
export { MotionEngine, subscribeTick, resample, easeOutCubic, easeInOutCubic, type EasingName, type Mark, type MotionItem } from "./react/motion";
export { useReplay, useReducedMotion, useViewport, KiceReplayContext, useKiceReplayKey } from "./react/hooks";
export { kiceBaseCss, ensureKiceStyles } from "./react/css";
export { KiceRichText, type KiceRichTextProps } from "./react/KiceRichText";
export { renderSvgChild, SvgAstList } from "./react/svgAst";
export type {
  KiceChartEvent,
  KiceTooltipRow,
  KiceTooltipData,
  KiceAnimationProps,
  KiceInteractionProps,
  KiceBaseReactProps,
} from "./react/types";

export interface KiceChartProps extends KiceBaseReactProps {
  spec: KiceChartSpec;
}

function StaticKiceChart({ spec, idPrefix, mathRenderer, axisTitleRenderer, className, style }: KiceChartProps) {
  const rendered = useMemo(
    () => renderKiceChart(spec, { idPrefix, mathRenderer, axisTitleRenderer }),
    [spec, idPrefix, mathRenderer, axisTitleRenderer],
  );
  return (
    <div
      className={className}
      style={{ display: "inline-block", lineHeight: 0, ...style }}
      dangerouslySetInnerHTML={{ __html: rendered.svg }}
    />
  );
}

/**
 * Top-level React component for any `KiceChartSpec`.
 * Dispatches bar-family specs (`kice-bar`, `kice-pyramid`, `kice-combo`) to their
 * animated & interactive React components, and falls back to static SVG for other types.
 */
export function KiceChart(props: KiceChartProps) {
  const { spec, ...rest } = props;
  if (spec.type === "kice-bar") {
    return <KiceBarChart spec={spec} {...(rest as Omit<KiceBarChartProps, "spec">)} />;
  }
  if (spec.type === "kice-pyramid") {
    return <KicePyramidChart spec={spec} {...(rest as Omit<KicePyramidChartProps, "spec">)} />;
  }
  if (spec.type === "kice-combo") {
    return <KiceComboChart spec={spec} {...(rest as Omit<KiceComboChartProps, "spec">)} />;
  }
  if (spec.type === "kice-pie") {
    return <KicePieChart spec={spec} {...(rest as Omit<KicePieChartProps, "spec">)} />;
  }
  if (spec.type === "kice-line") {
    return <KiceLineChart spec={spec} {...(rest as Omit<KiceLineChartProps, "spec">)} />;
  }
  if (spec.type === "kice-scatter") {
    return <KiceScatterChart spec={spec} {...(rest as Omit<KiceScatterChartProps, "spec">)} />;
  }
  if (spec.type === "kice-phase") {
    return <KicePhaseChart spec={spec} {...(rest as Omit<KicePhaseChartProps, "spec">)} />;
  }
  if (spec.type === "kice-energy-level") {
    return <KiceEnergyLevelChart spec={spec} {...(rest as Omit<KiceEnergyLevelChartProps, "spec">)} />;
  }
  if (spec.type === "kice-polar") {
    return <KicePolarChart spec={spec} {...(rest as Omit<KicePolarChartProps, "spec">)} />;
  }
  if (spec.type === "kice-ts-diagram") {
    return <KiceTSDiagramChart spec={spec} {...(rest as Omit<KiceTSDiagramChartProps, "spec">)} />;
  }
  if (spec.type === "kice-contour") {
    return <KiceContourChart spec={spec} {...(rest as Omit<KiceContourChartProps, "spec">)} />;
  }
  if (spec.type === "kice-panel" && hasInteractivePanelChild(spec)) {
    return <KicePanelChart spec={spec} {...(rest as Omit<KicePanelChartProps, "spec">)} />;
  }
  return <StaticKiceChart {...props} />;
}
