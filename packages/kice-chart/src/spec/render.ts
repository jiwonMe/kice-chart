/**
 * Top-level zero-dependency KICE SVG renderer.
 */

import { renderKicePanel, renderLeafChart } from "../charts/panel";
import { renderDocumentToString } from "../core/frame";
import type { KiceMathRenderer } from "../core/math";
import { DefsRegistry, type SvgElement } from "../core/svg";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceAxisTitleRenderer, KiceBaseSpec, KiceChartSpec } from "./types";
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
  /** Optional pluggable TeX/LaTeX math renderer (e.g. `createMathJaxRenderer`, `createKatexRenderer`, or custom). */
  mathRenderer?: KiceMathRenderer;
  /** Optional custom axis title renderer override. */
  axisTitleRenderer?: KiceAxisTitleRenderer;
}

function withRenderHooks<T extends KiceChartSpec>(spec: T, opts: RenderKiceOptions): T {
  if (!opts.mathRenderer && !opts.axisTitleRenderer) return spec;
  const mergeTheme = (t: KiceBaseSpec["theme"]): Partial<KiceTheme> => ({
    ...resolveKiceTheme(t),
    ...(opts.mathRenderer ? { mathRenderer: opts.mathRenderer } : {}),
    ...(opts.axisTitleRenderer ? { axisTitleRenderer: opts.axisTitleRenderer } : {}),
  });
  if (spec.type === "kice-panel") {
    return {
      ...spec,
      theme: mergeTheme(spec.theme),
      panels: spec.panels.map((p) => ({ ...p, theme: mergeTheme(p.theme ?? spec.theme) })),
    };
  }
  return { ...spec, theme: mergeTheme(spec.theme) };
}

export function renderKiceChart(spec: KiceChartSpec, opts: RenderKiceOptions = {}): RenderKiceResult {
  if (!opts.skipValidation) {
    const v = validateKiceSpec(spec);
    if (!v.valid) {
      throw new Error(`Invalid KICE chart spec: ${v.errors.map((e) => `${e.path}: ${e.message}`).join("; ")}`);
    }
  }
  const defs = new DefsRegistry(opts.idPrefix ?? "kc");
  const effective = withRenderHooks(spec, opts);
  const result = effective.type === "kice-panel" ? renderKicePanel(effective, defs) : renderLeafChart(effective, defs, false);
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
