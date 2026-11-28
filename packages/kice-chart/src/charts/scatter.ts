/**
 * kice-scatter: Scatter Plot + Bubble Size Scatter + Trajectory / Cycle Path
 * Covers KICE references:
 * - 산점도·좌표 표지 (96), 두 변수 좌표의 변화 경로 (9), 상태 경로·순환선 (16), 크기 기호 산점도 (3)
 */

import { buildKiceDocument } from "../core/frame";
import { DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import type { KiceScatterSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";
import { computeKiceScatterLayout } from "./scatter/layout";

export {
  computeKiceScatterLayout,
  type KiceScatterLayout,
  type KiceScatterPointLayout,
  type KiceScatterSeriesLayout,
} from "./scatter/layout";
export {
  compileScatterTrajectory,
  type CompiledScatterPathPiece,
  type CompiledScatterTrajectory,
} from "./scatter/paths";

export function renderKiceScatter(spec: KiceScatterSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const layout = computeKiceScatterLayout(spec, defs, embedded);
  const body: SvgChild[] = [...layout.underlayNodes];

  const pathNodes: SvgElement[] = [];
  const pointNodes: SvgElement[] = [];
  const labelNodes: SvgElement[] = [];

  for (const s of layout.series) {
    if (s.trajectory) {
      for (const piece of s.trajectory.pieces) {
        pathNodes.push(
          el("path", {
            d: piece.d,
            fill: "none",
            stroke: s.strokeColor,
            "stroke-width": s.strokeWidth,
            "stroke-dasharray": s.dashArray,
            "marker-end": piece.hasEndArrow && s.arrowId ? `url(#${s.arrowId})` : undefined,
          }),
        );
      }
    }
    for (const pt of s.points) {
      if (pt.markerNode) pointNodes.push(pt.markerNode);
      labelNodes.push(...pt.labelNodes);
    }
  }

  if (pathNodes.length > 0) body.push(el("g", { class: "kc-paths" }, pathNodes));
  body.push(el("g", { class: "kc-points" }, pointNodes));
  body.push(...layout.overlayNodes);
  if (labelNodes.length > 0) body.push(el("g", { class: "kc-point-labels" }, labelNodes));
  if (layout.sizeLegendNode) body.push(layout.sizeLegendNode);

  if (layout.legend) {
    const children: SvgElement[] = [];
    if (layout.legend.frameNode) children.push(layout.legend.frameNode);
    for (const item of layout.legend.items) children.push(...item.nodes);
    body.push(el("g", { class: "kc-legend" }, children));
  }

  return {
    node: buildKiceDocument({ width: layout.width, height: layout.height, spec, theme: layout.theme, defs, body, embedded }),
    width: layout.width,
    height: layout.height,
  };
}
