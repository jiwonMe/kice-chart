/**
 * Animated & interactive React components for all 22 kice-chart types (`kice-chart/react`).
 *
 * Every visual chart type renders with spring/dasharray entrance & update animations,
 * hover dimming, gliding KICE-typography tooltips, interactive legends, touch support,
 * keyboard navigation, and screen-reader tables — while preserving 100% print-faithful
 * KICE layout geometry.
 */

import { useMemo } from "react";
import { renderKiceChart } from "./spec/render";
import type { KiceChartSpec } from "./spec/types";
import { KiceBarChart, type KiceBarChartProps } from "./react/KiceBarChart";
import { KiceComboChart, type KiceComboChartProps } from "./react/KiceComboChart";
import { KiceContourChart, type KiceContourChartProps } from "./react/KiceContourChart";
import {
  KiceAreaChart,
  KiceElevationZoneChart,
  KiceEnergyBandChart,
  KicePolarityStripChart,
  KiceTreemapChart,
  type KiceAreaChartProps,
  type KiceElevationZoneChartProps,
  type KiceEnergyBandChartProps,
  type KicePolarityStripChartProps,
  type KiceTreemapChartProps,
} from "./react/KiceDiagramCharts";
import { KiceEnergyLevelChart, type KiceEnergyLevelChartProps } from "./react/KiceEnergyLevelChart";
import { KiceLineChart, type KiceLineChartProps } from "./react/KiceLineChart";
import { hasInteractivePanelChild, KicePanelChart, type KicePanelChartProps } from "./react/KicePanelChart";
import { KicePhaseChart, type KicePhaseChartProps } from "./react/KicePhaseChart";
import { KicePieChart, type KicePieChartProps } from "./react/KicePieChart";
import { KicePolarChart, type KicePolarChartProps } from "./react/KicePolarChart";
import { KicePyramidChart, type KicePyramidChartProps } from "./react/KicePyramidChart";
import { KiceScatterChart, type KiceScatterChartProps } from "./react/KiceScatterChart";
import {
  KiceNumberLineChart,
  KiceReactionPathChart,
  KiceSpectrumChart,
  KiceTernaryChart,
  KiceWindBarbChart,
  type KiceNumberLineChartProps,
  type KiceReactionPathChartProps,
  type KiceSpectrumChartProps,
  type KiceTernaryChartProps,
  type KiceWindBarbChartProps,
} from "./react/KiceScientificCharts";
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
export {
  KiceWindBarbChart,
  KiceSpectrumChart,
  KiceNumberLineChart,
  KiceTernaryChart,
  KiceReactionPathChart,
  type KiceWindBarbChartProps,
  type KiceSpectrumChartProps,
  type KiceNumberLineChartProps,
  type KiceTernaryChartProps,
  type KiceReactionPathChartProps,
} from "./react/KiceScientificCharts";
export {
  KiceEnergyBandChart,
  KiceAreaChart,
  KicePolarityStripChart,
  KiceTreemapChart,
  KiceElevationZoneChart,
  type KiceEnergyBandChartProps,
  type KiceAreaChartProps,
  type KicePolarityStripChartProps,
  type KiceTreemapChartProps,
  type KiceElevationZoneChartProps,
} from "./react/KiceDiagramCharts";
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
 * Dispatches all 21 interactive chart types and multi-panel plates to their
 * animated & interactive React components, and renders `kice-table` statically.
 */
export function KiceChart(props: KiceChartProps) {
  const { spec, ...rest } = props;
  switch (spec.type) {
    case "kice-bar":
      return <KiceBarChart spec={spec} {...(rest as Omit<KiceBarChartProps, "spec">)} />;
    case "kice-pyramid":
      return <KicePyramidChart spec={spec} {...(rest as Omit<KicePyramidChartProps, "spec">)} />;
    case "kice-combo":
      return <KiceComboChart spec={spec} {...(rest as Omit<KiceComboChartProps, "spec">)} />;
    case "kice-pie":
      return <KicePieChart spec={spec} {...(rest as Omit<KicePieChartProps, "spec">)} />;
    case "kice-line":
      return <KiceLineChart spec={spec} {...(rest as Omit<KiceLineChartProps, "spec">)} />;
    case "kice-scatter":
      return <KiceScatterChart spec={spec} {...(rest as Omit<KiceScatterChartProps, "spec">)} />;
    case "kice-phase":
      return <KicePhaseChart spec={spec} {...(rest as Omit<KicePhaseChartProps, "spec">)} />;
    case "kice-energy-level":
      return <KiceEnergyLevelChart spec={spec} {...(rest as Omit<KiceEnergyLevelChartProps, "spec">)} />;
    case "kice-polar":
      return <KicePolarChart spec={spec} {...(rest as Omit<KicePolarChartProps, "spec">)} />;
    case "kice-ts-diagram":
      return <KiceTSDiagramChart spec={spec} {...(rest as Omit<KiceTSDiagramChartProps, "spec">)} />;
    case "kice-contour":
      return <KiceContourChart spec={spec} {...(rest as Omit<KiceContourChartProps, "spec">)} />;
    case "kice-wind-barb":
      return <KiceWindBarbChart spec={spec} {...(rest as Omit<KiceWindBarbChartProps, "spec">)} />;
    case "kice-spectrum":
      return <KiceSpectrumChart spec={spec} {...(rest as Omit<KiceSpectrumChartProps, "spec">)} />;
    case "kice-number-line":
      return <KiceNumberLineChart spec={spec} {...(rest as Omit<KiceNumberLineChartProps, "spec">)} />;
    case "kice-ternary":
      return <KiceTernaryChart spec={spec} {...(rest as Omit<KiceTernaryChartProps, "spec">)} />;
    case "kice-reaction-path":
      return <KiceReactionPathChart spec={spec} {...(rest as Omit<KiceReactionPathChartProps, "spec">)} />;
    case "kice-energy-band":
      return <KiceEnergyBandChart spec={spec} {...(rest as Omit<KiceEnergyBandChartProps, "spec">)} />;
    case "kice-area":
      return <KiceAreaChart spec={spec} {...(rest as Omit<KiceAreaChartProps, "spec">)} />;
    case "kice-polarity-strip":
      return <KicePolarityStripChart spec={spec} {...(rest as Omit<KicePolarityStripChartProps, "spec">)} />;
    case "kice-treemap":
      return <KiceTreemapChart spec={spec} {...(rest as Omit<KiceTreemapChartProps, "spec">)} />;
    case "kice-elevation-zone":
      return <KiceElevationZoneChart spec={spec} {...(rest as Omit<KiceElevationZoneChartProps, "spec">)} />;
    case "kice-panel":
      if (hasInteractivePanelChild(spec)) {
        return <KicePanelChart spec={spec} {...(rest as Omit<KicePanelChartProps, "spec">)} />;
      }
      return <StaticKiceChart {...props} />;
    case "kice-table":
      return <StaticKiceChart {...props} />;
  }
}
