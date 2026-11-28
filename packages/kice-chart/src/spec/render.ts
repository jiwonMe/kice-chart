/**
 * Top-level zero-dependency KICE SVG renderer.
 */

import { renderKicePanel, renderLeafChart } from "../charts/panel";
import { renderDocumentToString } from "../core/frame";
import { DefsRegistry, type SvgElement } from "../core/svg";
import type { KiceChartSpec } from "./types";
import { validateKiceSpec } from "./validate";

export interface RenderKiceResult {
  svg: string;
  width: number;
  height: number;
  node: SvgElement;
}

export interface RenderKiceOptions {
  /** Prefix for generated SVG <defs> IDs (useful when embedding multiple SVGs in one HTML document) */
  idPrefix?: string;
  /** Skip runtime spec validation (default false) */
  skipValidation?: boolean;
}

export function renderKiceChart(spec: KiceChartSpec, opts: RenderKiceOptions = {}): RenderKiceResult {
  if (!opts.skipValidation) {
    const v = validateKiceSpec(spec);
    if (!v.valid) {
      throw new Error(`Invalid KICE chart spec: ${v.errors.map((e) => `${e.path}: ${e.message}`).join("; ")}`);
    }
  }
  const defs = new DefsRegistry(opts.idPrefix ?? "kc");
  const result = spec.type === "kice-panel" ? renderKicePanel(spec, defs) : renderLeafChart(spec, defs, false);
  return {
    svg: renderDocumentToString(result.node),
    width: result.width,
    height: result.height,
    node: result.node,
  };
}

/** Render a KICE chart spec directly to a standalone print-ready SVG string (zero runtime dependencies) */
export function renderKiceSvg(spec: KiceChartSpec, opts?: RenderKiceOptions): string {
  return renderKiceChart(spec, opts).svg;
}
