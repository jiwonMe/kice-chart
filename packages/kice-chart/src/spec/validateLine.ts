import type { KiceLineSpec } from "./types";
import type { KiceValidationIssue } from "./validate";

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function validateLine(spec: KiceLineSpec, prefix: string, errors: KiceValidationIssue[]): void {
  if (!Array.isArray(spec.series) || spec.series.length === 0) {
    errors.push({ path: `${prefix}.series`, message: "must contain at least one series" });
    return;
  }

  if (spec.plotRect) {
    const { x, y, w, h } = spec.plotRect;
    if (!finite(x) || !finite(y) || !(finite(w) && w > 0) || !(finite(h) && h > 0)) {
      errors.push({ path: `${prefix}.plotRect`, message: "plotRect requires finite x, y and positive w, h" });
    }
  }

  spec.series.forEach((s, si) => {
    const base = `${prefix}.series[${si}]`;
    if (s.wave) {
      if (!finite(s.wave.from) || !finite(s.wave.to) || !finite(s.wave.amplitude) || !(finite(s.wave.period) && s.wave.period > 0)) {
        errors.push({ path: `${base}.wave`, message: "wave requires finite from, to, amplitude, and positive period" });
      }
      return;
    }
    if (!Array.isArray(s.points) || s.points.length === 0) {
      errors.push({ path: `${base}.points`, message: "must contain at least one point (or a wave config)" });
      return;
    }
    let validPts = 0;
    s.points.forEach((pt, pi) => {
      if (pt === null) return;
      if (Array.isArray(pt)) {
        if (!finite(pt[0]) || !finite(pt[1])) {
          errors.push({ path: `${base}.points[${pi}]`, message: "point tuple must contain finite [x, y]" });
        } else {
          validPts++;
        }
        return;
      }
      if (!pt || typeof pt !== "object" || !finite(pt.x) || !finite(pt.y)) {
        errors.push({ path: `${base}.points[${pi}]`, message: "point object must contain finite x and y" });
        return;
      }
      if (pt.segment === "quad" && (!Array.isArray(pt.cp1) || !finite(pt.cp1[0]) || !finite(pt.cp1[1]))) {
        errors.push({ path: `${base}.points[${pi}].cp1`, message: "quad segment requires finite cp1 [x, y]" });
      }
      if (
        pt.segment === "cubic" &&
        (!Array.isArray(pt.cp1) || !finite(pt.cp1[0]) || !finite(pt.cp1[1]) || !Array.isArray(pt.cp2) || !finite(pt.cp2[0]) || !finite(pt.cp2[1]))
      ) {
        errors.push({ path: `${base}.points[${pi}]`, message: "cubic segment requires finite cp1 and cp2 [x, y]" });
      }
      validPts++;
    });
    if (validPts === 0) {
      errors.push({ path: `${base}.points`, message: "must contain at least one non-null point" });
    }
  });
}
