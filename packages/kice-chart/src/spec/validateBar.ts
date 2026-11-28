import type { KiceBarSpec } from "./types";
import type { KiceValidationIssue } from "./validate";

/** Validate indexed options here, before renderer array/string operations. */
export function validateBar(s: KiceBarSpec, prefix: string, errors: KiceValidationIssue[]): void {
  const error = (key: string, message: string) => errors.push({ path: `${prefix}.${key}`, message });
  const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
  const pair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(finite);
  const cats = s.categories;
  if (!Array.isArray(cats) || !cats.length || !cats.every(c => typeof c === "string")) {
    error("categories", "must be a non-empty string array");
  } else if (new Set(cats).size !== cats.length) {
    error("categories", "keys must be unique; use categoryLabels for repeated printed names");
  }
  if (!Array.isArray(s.series) || !s.series.length) error("series", "must contain at least one series");
  else s.series.forEach((series, i) => {
    const key = `series[${i}]`;
    if (!series || typeof series.label !== "string" || !Array.isArray(series.values)) {
      error(key, "must have a string label and a values array");
      return;
    }
    if (!series.values.every(v => v === null || (finite(v) && (s.layout !== "percent" || v >= 0)))) {
      error(`${key}.values`, s.layout === "percent" ? "percent composition requires finite non-negative values" : "values must be finite numbers");
    }
    for (const field of ["fills", "labels"] as const) {
      const entries = series[field];
      if (entries !== undefined && (!Array.isArray(entries) || !entries.every(v => v === null || typeof v === "string"))) {
        error(`${key}.${field}`, "must be an array of strings or null");
      }
    }
  });
  if (s.plotRect !== undefined && (!s.plotRect || ![s.plotRect.x, s.plotRect.y, s.plotRect.w, s.plotRect.h].every(finite) || s.plotRect.w <= 0 || s.plotRect.h <= 0)) {
    error("plotRect", "must have finite x, y and positive w, h");
  }
  for (const key of ["xAxis", "yAxis", "x2Axis"] as const) {
    const domain = s[key]?.domain;
    if (domain !== undefined && (!pair(domain) || domain[0] === domain[1])) error(`${key}.domain`, "provide two distinct finite endpoints");
  }
  if (s.categoryLabelOffset !== undefined && !finite(s.categoryLabelOffset)) error("categoryLabelOffset", "must be a finite pixel offset");
  const centers = s.categoryBand?.centers;
  if (centers !== undefined && (!Array.isArray(centers) || centers.length !== cats?.length || !centers.every(finite))) {
    error("categoryBand.centers", "provide one finite pixel offset per category");
  }
  if (s.categoryLabels !== undefined && (!Array.isArray(s.categoryLabels) || s.categoryLabels.length !== cats?.length || !s.categoryLabels.every(v => typeof v === "string"))) {
    error("categoryLabels", "provide one string per category");
  }
  if (s.categoryGroups !== undefined && (!Array.isArray(s.categoryGroups) || !s.categoryGroups.every(g => g && typeof g.label === "string" &&
    Number.isInteger(g.first) && Number.isInteger(g.last) && g.first >= 0 && g.last >= g.first && g.last < cats?.length))) {
    error("categoryGroups", "each group needs a label and inclusive first/last category indices");
  }
  for (const [key, value] of [["categoryBand.width", s.categoryBand?.width], ["groupGap", s.groupGap], ["barWidthRatio", s.barWidthRatio]] as const) {
    if (value !== undefined && !(finite(value) && value >= 0)) error(key, "must be a non-negative finite number");
  }
  if (s.legend?.origin !== undefined && !pair(s.legend.origin)) error("legend.origin", "must be [x, y] in SVG pixels");
  if (s.legend?.columns !== undefined && !(Number.isSafeInteger(s.legend.columns) && s.legend.columns >= 1)) error("legend.columns", "must be a positive integer");
  if (s.legend?.swatchSize !== undefined && (!pair(s.legend.swatchSize) || !s.legend.swatchSize.every(v => v > 0))) error("legend.swatchSize", "provide positive width and height");
  if (s.legend?.rowHeight !== undefined && !(finite(s.legend.rowHeight) && s.legend.rowHeight > 0)) error("legend.rowHeight", "must be a positive row pitch");
  const cut = s.valueBreak;
  if (cut !== undefined) {
    const domain = s.layout === "percent" ? [0, 100] : (s.orientation === "horizontal" ? s.xAxis : s.yAxis)?.domain;
    if (!cut || !pair(cut.domain) || cut.domain[0] >= cut.domain[1] || (pair(domain) && (Math.min(...domain) >= cut.domain[0] || cut.domain[1] >= Math.max(...domain)))) {
      error("valueBreak.domain", "break endpoints must be increasing and strictly inside the value domain");
    }
    if (!(cut && finite(cut.at) && cut.at > 0 && cut.at < 1)) error("valueBreak.at", "break position must be between 0 and 1 (exclusive)");
    for (const k of ["gap", "waveLength", "amplitude"] as const) {
      const v = cut?.[k];
      if (v !== undefined && !(finite(v) && (k === "amplitude" ? v >= 0 : v > 0))) error(`valueBreak.${k}`, "invalid wave dimension");
    }
  }
}
