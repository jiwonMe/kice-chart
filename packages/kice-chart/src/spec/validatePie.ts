import type { KicePieSpec, KicePiePlateSpec } from "./types";
import type { KiceValidationIssue } from "./validate";

const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const point = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every(finite);

export function validatePie(spec: KicePieSpec | KicePiePlateSpec, path: string, errors: KiceValidationIssue[]) {
  const fail = (path: string, message: string) => errors.push({ path, message });
  if (spec.rules !== undefined && (!Array.isArray(spec.rules) || !spec.rules.every(r => r && point(r.from) && point(r.to)))) fail(`${path}.rules`, "expected divider segments with two endpoints");
  const multi = "plots" in spec;
  const plots = multi ? spec.plots : [spec];
  if (!Array.isArray(plots) || !plots.length) return fail(`${path}.plots`, "expected a nonempty array of pies");
  if (multi && "slices" in spec) fail(path, "use either plots or slices, not both");
  plots.forEach((plot, i) => {
    const p = multi ? `${path}.plots[${i}]` : path;
    if (!plot || typeof plot !== "object") return fail(p, "expected a pie plot");
    for (const key of ["heading", "below", "tag", "centerLabel"] as const) {
      if (plot[key] !== undefined && typeof plot[key] !== "string") fail(`${p}.${key}`, "expected text");
    }
    if (plot.center !== undefined && !point(plot.center)) fail(`${p}.center`, "expected [x, y] in pixels");
    for (const key of ["radius", "headingGap", "outlineWidth", "depth", "divisions", "startAngle", "innerRadiusRatio", "ringBoundaryRatio"] as const) {
      const v = plot[key];
      if (v === undefined) continue;
      if (!finite(v) || (key !== "startAngle" && v < 0) || (key === "radius" && v === 0) ||
          (key === "divisions" && (!Number.isInteger(v) || v > 360)) || (key === "ringBoundaryRatio" && (v <= 0 || v >= 1)) ||
          (key === "innerRadiusRatio" && v >= (plot.outerSlices?.length ? plot.ringBoundaryRatio ?? 0.57 : 1))) fail(`${p}.${key}`, "invalid pie dimension");
    }
    for (const key of ["slices", "outerSlices"] as const) {
      const slices = plot[key];
      if (key === "outerSlices" && slices === undefined) continue;
      if (!Array.isArray(slices) || !slices.length) { fail(`${p}.${key}`, "must contain at least one slice"); continue; }
      let sum = 0;
      slices.forEach((s, j) => {
        const at = `${p}.${key}[${j}]`;
        if (!s || typeof s !== "object") return fail(at, "expected a slice");
        if (!finite(s.value) || s.value < 0) fail(`${at}.value`, "expected a finite nonnegative value");
        else sum += s.value;
        if (typeof s.label !== "string" || (s.displayValue !== undefined && typeof s.displayValue !== "string")) fail(at, "expected string labels");
        if (s.labelAt !== undefined && !point(s.labelAt)) fail(`${at}.labelAt`, "expected [x, y] in pixels");
        if (s.leader !== undefined && (!Array.isArray(s.leader) || !s.leader.every(point))) fail(`${at}.leader`, "expected an array of points");
        if (s.explode !== undefined && (!finite(s.explode) || s.explode < 0)) fail(`${at}.explode`, "expected nonnegative pixels");
      });
      if (!(sum > 0 && finite(sum))) fail(`${p}.${key}`, "ring total must be positive and finite");
    }
  });
}
