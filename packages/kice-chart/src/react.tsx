/**
 * Optional React wrapper for kice-chart (`kice-chart/react`).
 * Renders the exact same deterministic zero-dep SVG produced by `renderKiceSvg`.
 */

import { useMemo, type CSSProperties } from "react";
import { renderKiceChart } from "./spec/render";
import type { KiceChartSpec } from "./spec/types";

export interface KiceChartProps {
  spec: KiceChartSpec;
  idPrefix?: string;
  className?: string;
  style?: CSSProperties;
}

export function KiceChart({ spec, idPrefix, className, style }: KiceChartProps) {
  const rendered = useMemo(() => renderKiceChart(spec, { idPrefix }), [spec, idPrefix]);
  return (
    <div
      className={className}
      style={{ display: "inline-block", lineHeight: 0, ...style }}
      dangerouslySetInnerHTML={{ __html: rendered.svg }}
    />
  );
}
