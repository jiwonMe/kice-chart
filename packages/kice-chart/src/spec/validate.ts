/**
 * Runtime validation for all 22 KICE chart specs with concise diagnostic paths.
 */

import type { KiceChartSpec } from "./types";

export interface KiceValidationIssue {
  path: string;
  message: string;
}

export interface KiceValidationResult {
  valid: boolean;
  errors: KiceValidationIssue[];
}

export const KICE_CHART_TYPES = [
  "kice-combo",
  "kice-bar",
  "kice-line",
  "kice-scatter",
  "kice-pyramid",
  "kice-pie",
  "kice-phase",
  "kice-energy-level",
  "kice-polar",
  "kice-contour",
  "kice-ts-diagram",
  "kice-wind-barb",
  "kice-spectrum",
  "kice-number-line",
  "kice-reaction-path",
  "kice-ternary",
  "kice-area",
  "kice-energy-band",
  "kice-elevation-zone",
  "kice-treemap",
  "kice-polarity-strip",
  "kice-table",
  "kice-panel",
] as const;

const TYPE_SET = new Set<string>(KICE_CHART_TYPES);

export function validateKiceSpec(spec: unknown): KiceValidationResult {
  const errors: KiceValidationIssue[] = [];
  const check = (obj: unknown, prefix: string) => {
    if (!obj || typeof obj !== "object") {
      errors.push({ path: prefix || "$", message: "spec must be an object" });
      return;
    }
    const s = obj as Record<string, unknown>;
    if (typeof s.type !== "string" || !TYPE_SET.has(s.type)) {
      errors.push({
        path: `${prefix}.type`,
        message: `unsupported type "${String(s.type)}". Expected one of: ${KICE_CHART_TYPES.join(", ")}`,
      });
      return;
    }

    const typed = s as unknown as KiceChartSpec;
    switch (typed.type) {
      case "kice-combo":
        if (!Array.isArray(typed.categories) || typed.categories.length === 0) {
          errors.push({ path: `${prefix}.categories`, message: "must be a non-empty string array" });
        }
        if (!Array.isArray(typed.bars) || !Array.isArray(typed.lines)) {
          errors.push({ path: `${prefix}`, message: "bars and lines arrays are required" });
        }
        break;
      case "kice-bar":
        if (!Array.isArray(typed.categories) || typed.categories.length === 0) {
          errors.push({ path: `${prefix}.categories`, message: "must be a non-empty string array" });
        }
        if (!Array.isArray(typed.series) || typed.series.length === 0) {
          errors.push({ path: `${prefix}.series`, message: "must contain at least one series" });
        }
        break;
      case "kice-line":
      case "kice-scatter":
      case "kice-ts-diagram":
      case "kice-area":
        if (!Array.isArray(typed.series) || typed.series.length === 0) {
          errors.push({ path: `${prefix}.series`, message: "must contain at least one series" });
        }
        break;
      case "kice-pyramid":
        if ((!Array.isArray(typed.rows) || typed.rows.length === 0) && (!Array.isArray(typed.panels) || typed.panels.length === 0)) {
          errors.push({ path: `${prefix}.rows`, message: "either rows or panels must be non-empty" });
        }
        break;
      case "kice-pie":
        if (!Array.isArray(typed.slices) || typed.slices.length === 0) {
          errors.push({ path: `${prefix}.slices`, message: "must contain at least one slice" });
        }
        break;
      case "kice-phase":
      case "kice-reaction-path":
        if (!Array.isArray(typed.curves) || typed.curves.length === 0) {
          errors.push({ path: `${prefix}.curves`, message: "must contain at least one curve" });
        }
        break;
      case "kice-energy-level":
        if (!Array.isArray(typed.levels) || typed.levels.length === 0) {
          errors.push({ path: `${prefix}.levels`, message: "must contain at least one energy level" });
        }
        break;
      case "kice-polar":
        if (!Array.isArray(typed.axes) || typed.axes.length < 3) {
          errors.push({ path: `${prefix}.axes`, message: "must contain at least 3 radial axes" });
        }
        break;
      case "kice-contour":
        if ((!Array.isArray(typed.contours) || typed.contours.length === 0) && !typed.grid) {
          errors.push({ path: `${prefix}`, message: "either contours or grid must be provided" });
        }
        break;
      case "kice-wind-barb":
        if (!Array.isArray(typed.observations) || typed.observations.length === 0) {
          errors.push({ path: `${prefix}.observations`, message: "must contain at least one observation" });
        }
        break;
      case "kice-spectrum":
        if (!Array.isArray(typed.strips) || typed.strips.length === 0) {
          errors.push({ path: `${prefix}.strips`, message: "must contain at least one spectrum strip" });
        }
        break;
      case "kice-number-line":
        if (!Array.isArray(typed.bands) || typed.bands.length === 0) {
          errors.push({ path: `${prefix}.bands`, message: "must contain at least one interval band" });
        }
        break;
      case "kice-ternary":
        if (!Array.isArray(typed.axes) || typed.axes.length !== 3) {
          errors.push({ path: `${prefix}.axes`, message: "must contain exactly 3 axis labels" });
        }
        break;
      case "kice-energy-band":
        if (!Array.isArray(typed.columns) || typed.columns.length === 0) {
          errors.push({ path: `${prefix}.columns`, message: "must contain at least one band column" });
        }
        break;
      case "kice-elevation-zone":
        if (!Array.isArray(typed.zones) || typed.zones.length === 0) {
          errors.push({ path: `${prefix}.zones`, message: "must contain at least one altitude zone" });
        }
        break;
      case "kice-treemap":
        if ((!Array.isArray(typed.items) || typed.items.length === 0) && (!Array.isArray(typed.panels) || typed.panels.length === 0)) {
          errors.push({ path: `${prefix}.items`, message: "either items or panels must be non-empty" });
        }
        break;
      case "kice-polarity-strip":
        if (!Array.isArray(typed.polarity) || typed.polarity.length === 0) {
          errors.push({ path: `${prefix}.polarity`, message: "must contain at least one polarity interval" });
        }
        break;
      case "kice-table":
        if (!Array.isArray(typed.headers) || typed.headers.length === 0) {
          errors.push({ path: `${prefix}.headers`, message: "must contain at least one header cell" });
        }
        break;
      case "kice-panel":
        if (!Array.isArray(typed.panels) || typed.panels.length === 0) {
          errors.push({ path: `${prefix}.panels`, message: "must contain at least one child panel" });
        } else {
          typed.panels.forEach((child, i) => check(child, `${prefix}.panels[${i}]`));
        }
        break;
    }
  };

  check(spec, "$");
  return { valid: errors.length === 0, errors };
}
