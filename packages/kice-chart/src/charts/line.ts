/**
 * kice-line: Multi-series Line / Piecewise-Linear Motion / Function Curve / Step / Depth Profile
 * Covers KICE references:
 * - 시계열·계열 비교선 (196), 두 변수의 함수·관계 곡선 (147), 파형·주기 곡선 (65),
 *   구간별 직선·운동 그래프 (49), 계단형 상태 변화 (39), 고도·수심별 연직 분포선 (27)
 */

import { buildKiceDocument } from "../core/frame";
import { DefsRegistry, el, type SvgChild, type SvgElement } from "../core/svg";
import type { KiceLineSpec } from "../spec/types";
import type { RenderChartResult } from "./combo";
import { computeKiceLineLayout } from "./line/layout";

export {
  computeKiceLineLayout,
  type KiceLineLayout,
  type KiceLineSeriesLayout,
  type KiceLineTimedMarker,
  type KiceLineStop,
  type KiceLineStopEntry,
} from "./line/layout";
export {
  animatedDashArray,
  compileSeriesGeometry,
  expandWavePoints,
  resolveSeriesPoints,
  sampleSeriesAtDataX,
  sampleSeriesAtDataY,
  type CompiledJump,
  type CompiledLineRun,
  type CompiledSegment,
  type CompiledSeriesGeometry,
  type ResolvedLinePoint,
} from "./line/geometry";

export function renderKiceLine(spec: KiceLineSpec, defs = new DefsRegistry(), embedded = false): RenderChartResult {
  const layout = computeKiceLineLayout(spec, defs, embedded);
  const body: SvgChild[] = [...layout.underlayNodes];

  const areaNodes: SvgElement[] = [];
  const lineNodes: SvgElement[] = [];
  const directLabels: SvgElement[] = [];

  for (const s of layout.series) {
    for (const run of s.geometry.runs) {
      if (s.areaFill && run.areaD) {
        areaNodes.push(
          el("path", {
            d: run.areaD,
            fill: s.areaFill,
            opacity: s.areaOpacity,
            stroke: "none",
          }),
        );
      }
      if (run.points.length > 1) {
        lineNodes.push(
          el("path", {
            d: run.pathD,
            fill: "none",
            stroke: s.strokeColor,
            "stroke-width": s.strokeWidth,
            "stroke-dasharray": s.dashArray,
            "stroke-linejoin": s.lineJoin,
            "stroke-linecap": s.lineJoin === "round" ? "round" : "butt",
            "marker-end": s.arrowEndId ? `url(#${s.arrowEndId})` : undefined,
          }),
        );
      }
    }

    for (const jump of s.geometry.jumps) {
      lineNodes.push(
        el("line", {
          x1: jump.x1,
          y1: jump.y1,
          x2: jump.x2,
          y2: jump.y2,
          stroke: jump.style === "solid" ? s.strokeColor : layout.theme.ink,
          "stroke-width": jump.style === "solid" ? s.strokeWidth : layout.theme.stroke.dropLine,
          "stroke-dasharray": jump.style === "dashed" ? layout.theme.gridDash : undefined,
        }),
      );
    }

    lineNodes.push(...s.milestoneNodes, ...s.markerNodes);
    directLabels.push(...s.areaLabelNodes, ...s.directLabelNodes);
  }

  if (areaNodes.length > 0) body.push(el("g", { class: "kc-areas" }, areaNodes));
  body.push(el("g", { class: "kc-lines" }, lineNodes));
  if (directLabels.length > 0) body.push(el("g", { class: "kc-direct-labels" }, directLabels));
  body.push(...layout.overlayNodes);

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
