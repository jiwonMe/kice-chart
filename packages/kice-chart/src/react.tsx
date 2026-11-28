/**
 * Optional React wrapper for kice-chart (`kice-chart/react`).
 * Renders the exact same deterministic zero-dep SVG produced by `renderKiceSvg`.
 */

import { useMemo, type CSSProperties } from "react";
import type { KiceMathRenderer } from "./core/math";
import { renderKiceChart } from "./spec/render";
import type { KiceAxisTitleRenderer, KiceChartSpec } from "./spec/types";

export interface KiceChartProps {
  spec: KiceChartSpec;
  idPrefix?: string;
  mathRenderer?: KiceMathRenderer;
  axisTitleRenderer?: KiceAxisTitleRenderer;
  className?: string;
  style?: CSSProperties;
}

export function KiceChart({ spec, idPrefix, mathRenderer, axisTitleRenderer, className, style }: KiceChartProps) {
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
