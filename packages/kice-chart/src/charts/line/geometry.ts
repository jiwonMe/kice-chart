/**
 * Pure curve & piecewise-segment geometry compiler for kice-line (and reusable by
 * kice-area, kice-phase, kice-reaction-path, and interactive React line charts).
 *
 * Supports mixed per-segment transitions inside a single series:
 * - "linear": crisp piecewise straight segment
 * - "smooth": monotone cubic Hermite (Fritsch-Carlson) / Catmull-Rom spline
 * - "sigmoid": horizontal-tangent cubic S-curve (physics collision velocity transitions)
 * - "quad": quadratic Bezier via data-space control point `cp1`
 * - "cubic": explicit cubic Bezier via data-space `cp1`, `cp2`
 * - "step-after" | "step-before" | "step-open": step plateaus & discontinuous steps
 * - "jump-dashed" | "jump-solid": explicit vertical/direct jump connector between runs
 * - `null` points: clean discontinuity gap without connector
 */

import type { KiceMarkerShape } from "../../core/patterns";
import { n } from "../../core/svg";
import type { KiceLineSegmentKind, KiceLineSeries, KiceWaveConfig, KiceXYPoint } from "../../spec/types";

export interface ResolvedLinePoint {
  x: number;
  y: number;
  dataX: number;
  dataY: number;
  segment?: KiceLineSegmentKind;
  cp1?: { x: number; y: number };
  cp2?: { x: number; y: number };
  label?: string;
  labelOffset?: [number, number];
  marker?: KiceMarkerShape;
}

export interface CompiledSegment {
  from: ResolvedLinePoint;
  to: ResolvedLinePoint;
  kind: Exclude<KiceLineSegmentKind, "jump-dashed" | "jump-solid">;
  c1?: { x: number; y: number };
  c2?: { x: number; y: number };
  length: number;
}

export interface CompiledLineRun {
  points: ResolvedLinePoint[];
  segments: CompiledSegment[];
  pathD: string;
  areaD: string | null;
  /** Cumulative arc offset from start of series (in declared point order) */
  startOffset: number;
  length: number;
  areaCenter: { x: number; y: number } | null;
}

export interface CompiledJump {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  style: "dashed" | "solid";
  /** Cumulative arc offset from start of series (in declared point order) */
  startOffset: number;
  length: number;
}

export interface CompiledSeriesGeometry {
  runs: CompiledLineRun[];
  jumps: CompiledJump[];
  totalLength: number;
}

/**
 * Computes a progressive SVG `stroke-dasharray` that reveals `drawn` pixels
 * strictly in declared SVG path order while keeping dashed/dotted/dashdot
 * patterns completely stationary (no crawling or swimming).
 */
export function animatedDashArray(dashArray: string | undefined, drawn: number, totalLength: number): string | undefined {
  if (!(totalLength > 0)) return dashArray;
  if (drawn >= totalLength - 0.05) return dashArray;
  const hideGap = n(totalLength + 4);
  if (drawn <= 0.01) return `0 ${hideGap}`;

  const rawPattern = dashArray
    ? dashArray
        .trim()
        .split(/[\s,]+/)
        .map(Number)
        .filter((v) => Number.isFinite(v) && v > 0)
    : [];

  if (rawPattern.length === 0) {
    return `${n(drawn)} ${hideGap}`;
  }

  const pattern = rawPattern.length % 2 === 1 ? [...rawPattern, ...rawPattern] : rawPattern;
  const out: number[] = [];
  let acc = 0;
  let i = 0;
  const maxSteps = 2048;

  while (acc < drawn - 1e-4 && i < maxSteps) {
    const segLen = pattern[i % pattern.length];
    const isDash = i % 2 === 0;
    if (acc + segLen <= drawn) {
      out.push(n(segLen));
      acc += segLen;
      i++;
    } else {
      if (isDash) {
        out.push(n(drawn - acc), hideGap);
      } else {
        out.push(hideGap);
      }
      return out.join(" ");
    }
  }

  if (out.length === 0) return `0 ${hideGap}`;
  if (out.length % 2 === 1) {
    out.push(hideGap);
  } else {
    out[out.length - 1] = hideGap;
  }
  return out.join(" ");
}

function cubicLength(p0: { x: number; y: number }, c1: { x: number; y: number }, c2: { x: number; y: number }, p1: { x: number; y: number }, steps = 12): number {
  let len = 0;
  let px = p0.x;
  let py = p0.y;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p1.x;
    const y = u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p1.y;
    len += Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  return len;
}

function quadLength(p0: { x: number; y: number }, c: { x: number; y: number }, p1: { x: number; y: number }, steps = 10): number {
  let len = 0;
  let px = p0.x;
  let py = p0.y;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * p0.x + 2 * u * t * c.x + t * t * p1.x;
    const y = u * u * p0.y + 2 * u * t * c.y + t * t * p1.y;
    len += Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  return len;
}

/** Compute Fritsch-Carlson monotone Hermite tangents (or Catmull-Rom when non-monotonic in X) for a smooth run. */
function smoothControls(pts: readonly ResolvedLinePoint[]): { c1: { x: number; y: number }; c2: { x: number; y: number } }[] {
  const len = pts.length;
  if (len < 2) return [];
  const monoX = pts.every((p, i) => i === 0 || p.x > pts[i - 1].x);
  const out: { c1: { x: number; y: number }; c2: { x: number; y: number } }[] = [];

  if (!monoX) {
    for (let i = 0; i < len - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(len - 1, i + 2)];
      out.push({
        c1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
        c2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      });
    }
    return out;
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < len - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x);
    dy.push(pts[i + 1].y - pts[i].y);
    m.push(dy[i] / (dx[i] || 1));
  }
  const tangents = new Array<number>(len);
  tangents[0] = m[0];
  tangents[len - 1] = m[len - 2];
  for (let i = 1; i < len - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
    }
  }

  for (let i = 0; i < len - 1; i++) {
    const h = dx[i] / 3;
    out.push({
      c1: { x: pts[i].x + h, y: pts[i].y + tangents[i] * h },
      c2: { x: pts[i + 1].x - h, y: pts[i + 1].y - tangents[i + 1] * h },
    });
  }
  return out;
}

/** Generate smooth sampled `[x, y]` points from a declarative `KiceWaveConfig`. */
export function expandWavePoints(wave: KiceWaveConfig): [number, number][] {
  const count = Math.max(16, Math.min(480, Math.round(wave.samples ?? 96)));
  const span = wave.to - wave.from;
  if (!(wave.period > 0) || !Number.isFinite(span)) return [];
  const phase = wave.phase ?? 0;
  const offset = wave.offset ?? 0;
  const kind = wave.kind ?? "sin";
  const out: [number, number][] = [];
  for (let i = 0; i <= count; i++) {
    const x = wave.from + (span * i) / count;
    const theta = (2 * Math.PI * (x - phase)) / wave.period;
    const base = kind === "cos" ? Math.cos(theta) : kind === "sin2" ? Math.sin(theta) * Math.sin(theta) : Math.sin(theta);
    let amp = wave.amplitude;
    if (wave.beatPeriod && wave.beatPeriod > 0) {
      const bMin = wave.beatMin ?? 0.35;
      const env = bMin + (1 - bMin) * Math.abs(Math.sin((Math.PI * (x - phase)) / wave.beatPeriod));
      amp *= env;
    }
    out.push([x, offset + amp * base]);
  }
  return out;
}

/** Key quarter-period inspection X coordinates (crests, troughs, zero-crossings) for a wave series. */
export function waveKeyXs(wave: KiceWaveConfig): number[] {
  if (!(wave.period > 0)) return [];
  const lo = Math.min(wave.from, wave.to);
  const hi = Math.max(wave.from, wave.to);
  const step = wave.period / 4;
  const phase = wave.phase ?? 0;
  const startIdx = Math.ceil((lo - phase) / step - 1e-6);
  const endIdx = Math.floor((hi - phase) / step + 1e-6);
  const out: number[] = [lo];
  for (let k = startIdx; k <= endIdx && out.length < 48; k++) {
    const x = phase + k * step;
    if (x > lo + 1e-6 && x < hi - 1e-6) out.push(Number(x.toPrecision(10)));
  }
  out.push(hi);
  return out;
}

/** Return the effective raw points for a line series (expanding `wave` when provided). */
export function seriesRawPoints(series: KiceLineSeries): ([number, number] | KiceXYPoint | null)[] {
  if (series.wave) return expandWavePoints(series.wave);
  return series.points ?? [];
}

/** Normalize raw series points (preserving `null` gap entries) into pixel coordinates. */
export function resolveSeriesPoints(
  points: ([number, number] | KiceXYPoint | null)[],
  xToPx: (x: number) => number | undefined,
  yToPx: (y: number) => number,
): (ResolvedLinePoint | null)[] {
  return points.map((raw) => {
    if (raw === null) return null;
    const pt: KiceXYPoint = Array.isArray(raw) ? { x: raw[0], y: raw[1] } : raw;
    const x = xToPx(pt.x);
    const y = yToPx(pt.y);
    if (x === undefined || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const cp1 = pt.cp1
      ? (() => {
          const cx = xToPx(pt.cp1[0]);
          const cy = yToPx(pt.cp1[1]);
          return cx !== undefined && Number.isFinite(cx) && Number.isFinite(cy) ? { x: cx, y: cy } : undefined;
        })()
      : undefined;
    const cp2 = pt.cp2
      ? (() => {
          const cx = xToPx(pt.cp2[0]);
          const cy = yToPx(pt.cp2[1]);
          return cx !== undefined && Number.isFinite(cx) && Number.isFinite(cy) ? { x: cx, y: cy } : undefined;
        })()
      : undefined;
    return {
      x,
      y,
      dataX: pt.x,
      dataY: pt.y,
      segment: pt.segment,
      cp1,
      cp2,
      label: pt.label,
      labelOffset: pt.labelOffset,
      marker: pt.marker,
    };
  });
}

function compileSingleRun(
  pts: ResolvedLinePoint[],
  defaultCurve: Exclude<KiceLineSeries["curve"], "step-open" | undefined>,
  areaBasePx: number | null,
  startOffset = 0,
): CompiledLineRun {
  if (pts.length === 0) {
    return { points: [], segments: [], pathD: "", areaD: null, startOffset, length: 0, areaCenter: null };
  }
  if (pts.length === 1) {
    return {
      points: pts,
      segments: [],
      pathD: `M ${n(pts[0].x)} ${n(pts[0].y)}`,
      areaD: null,
      startOffset,
      length: 0,
      areaCenter: null,
    };
  }

  const hasSmooth = pts.some((p, i) => i > 0 && (p.segment ?? defaultCurve) === "smooth");
  const smoothC = hasSmooth ? smoothControls(pts) : null;

  const parts: string[] = [`M ${n(pts[0].x)} ${n(pts[0].y)}`];
  const segments: CompiledSegment[] = [];
  let totalLen = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const kind = (b.segment ?? defaultCurve) as Exclude<KiceLineSegmentKind, "jump-dashed" | "jump-solid">;

    if (kind === "smooth" && smoothC) {
      const { c1, c2 } = smoothC[i];
      parts.push(`C ${n(c1.x)} ${n(c1.y)} ${n(c2.x)} ${n(c2.y)} ${n(b.x)} ${n(b.y)}`);
      const len = cubicLength(a, c1, c2, b);
      segments.push({ from: a, to: b, kind, c1, c2, length: len });
      totalLen += len;
    } else if (kind === "sigmoid") {
      // Horizontal tangents at both endpoints (textbook physics collision transition)
      const midX = (a.x + b.x) / 2;
      const c1 = { x: midX, y: a.y };
      const c2 = { x: midX, y: b.y };
      parts.push(`C ${n(c1.x)} ${n(c1.y)} ${n(c2.x)} ${n(c2.y)} ${n(b.x)} ${n(b.y)}`);
      const len = cubicLength(a, c1, c2, b);
      segments.push({ from: a, to: b, kind, c1, c2, length: len });
      totalLen += len;
    } else if (kind === "quad" && b.cp1) {
      parts.push(`Q ${n(b.cp1.x)} ${n(b.cp1.y)} ${n(b.x)} ${n(b.y)}`);
      const len = quadLength(a, b.cp1, b);
      segments.push({ from: a, to: b, kind, c1: b.cp1, length: len });
      totalLen += len;
    } else if (kind === "cubic" && b.cp1 && b.cp2) {
      parts.push(`C ${n(b.cp1.x)} ${n(b.cp1.y)} ${n(b.cp2.x)} ${n(b.cp2.y)} ${n(b.x)} ${n(b.y)}`);
      const len = cubicLength(a, b.cp1, b.cp2, b);
      segments.push({ from: a, to: b, kind, c1: b.cp1, c2: b.cp2, length: len });
      totalLen += len;
    } else if (kind === "step-after") {
      parts.push(`H ${n(b.x)} V ${n(b.y)}`);
      const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
      segments.push({ from: a, to: b, kind, length: len });
      totalLen += len;
    } else if (kind === "step-before") {
      parts.push(`V ${n(b.y)} H ${n(b.x)}`);
      const len = Math.abs(b.y - a.y) + Math.abs(b.x - a.x);
      segments.push({ from: a, to: b, kind, length: len });
      totalLen += len;
    } else {
      parts.push(`L ${n(b.x)} ${n(b.y)}`);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      segments.push({ from: a, to: b, kind: "linear", length: len });
      totalLen += len;
    }
  }

  const pathD = parts.join(" ");
  let areaD: string | null = null;
  let areaCenter: { x: number; y: number } | null = null;

  if (areaBasePx !== null) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    areaD = `${pathD} L ${n(last.x)} ${n(areaBasePx)} L ${n(first.x)} ${n(areaBasePx)} Z`;

    // Estimate visual centroid inside the shaded lobe for area labels (e.g. "6 N·s", "2S")
    let weightSum = 0;
    let cxSum = 0;
    let cySum = 0;
    for (const seg of segments) {
      const samples = 6;
      for (let k = 0; k < samples; k++) {
        const t = (k + 0.5) / samples;
        const pt = evalSegmentAtT(seg, t);
        const h = Math.abs(areaBasePx - pt.y);
        const w = Math.abs(seg.to.x - seg.from.x) / samples;
        const area = h * w;
        weightSum += area;
        cxSum += pt.x * area;
        cySum += ((pt.y + areaBasePx) / 2) * area;
      }
    }
    if (weightSum > 0) {
      areaCenter = { x: cxSum / weightSum, y: cySum / weightSum };
    } else {
      areaCenter = { x: (first.x + last.x) / 2, y: (first.y + last.y + areaBasePx) / 3 };
    }
  }

  return { points: pts, segments, pathD, areaD, startOffset, length: totalLen, areaCenter };
}

/** Compile a series' resolved points into continuous SVG runs plus discontinuous jumps. */
export function compileSeriesGeometry(
  resolved: readonly (ResolvedLinePoint | null)[],
  curve: KiceLineSeries["curve"] = "linear",
  areaBasePx: number | null = null,
): CompiledSeriesGeometry {
  const runs: CompiledLineRun[] = [];
  const jumps: CompiledJump[] = [];
  let cursor = 0;

  if (curve === "step-open") {
    // Discontinuous plateaus: each interval [i, i+1] is a horizontal run + optional dashed vertical jump
    const solid = resolved.filter((p): p is ResolvedLinePoint => p !== null);
    for (let i = 0; i < solid.length - 1; i++) {
      const a = solid[i];
      const b = solid[i + 1];
      const endPt: ResolvedLinePoint = { ...b, y: a.y, dataY: a.dataY };
      const run = compileSingleRun([a, endPt], "linear", areaBasePx, cursor);
      runs.push(run);
      cursor += run.length;
      if (Math.abs(b.y - a.y) > 0.5) {
        const jLen = Math.hypot(0, b.y - a.y);
        jumps.push({ x1: b.x, y1: a.y, x2: b.x, y2: b.y, style: "dashed", startOffset: cursor, length: jLen });
        cursor += jLen;
      }
    }
    return { runs, jumps, totalLength: cursor };
  }

  const defaultCurve = curve ?? "linear";
  let current: ResolvedLinePoint[] = [];

  const flush = () => {
    if (current.length > 0) {
      const run = compileSingleRun(current, defaultCurve, areaBasePx, cursor);
      runs.push(run);
      cursor += run.length;
      current = [];
    }
  };

  for (const pt of resolved) {
    if (pt === null) {
      flush();
      continue;
    }
    if (current.length > 0 && (pt.segment === "jump-dashed" || pt.segment === "jump-solid")) {
      const prev = current[current.length - 1];
      flush();
      const jLen = Math.hypot(pt.x - prev.x, pt.y - prev.y);
      jumps.push({
        x1: prev.x,
        y1: prev.y,
        x2: pt.x,
        y2: pt.y,
        style: pt.segment === "jump-solid" ? "solid" : "dashed",
        startOffset: cursor,
        length: jLen,
      });
      cursor += jLen;
      current.push({ ...pt, segment: undefined });
      continue;
    }
    current.push(pt);
  }
  flush();

  return { runs, jumps, totalLength: cursor };
}

export function evalSegmentAtT(seg: CompiledSegment, t: number): { x: number; y: number } {
  const u = 1 - t;
  if ((seg.kind === "smooth" || seg.kind === "sigmoid" || seg.kind === "cubic") && seg.c1 && seg.c2) {
    return {
      x: u * u * u * seg.from.x + 3 * u * u * t * seg.c1.x + 3 * u * t * t * seg.c2.x + t * t * t * seg.to.x,
      y: u * u * u * seg.from.y + 3 * u * u * t * seg.c1.y + 3 * u * t * t * seg.c2.y + t * t * t * seg.to.y,
    };
  }
  if (seg.kind === "quad" && seg.c1) {
    return {
      x: u * u * seg.from.x + 2 * u * t * seg.c1.x + t * t * seg.to.x,
      y: u * u * seg.from.y + 2 * u * t * seg.c1.y + t * t * seg.to.y,
    };
  }
  if (seg.kind === "step-after") {
    return { x: seg.from.x + (seg.to.x - seg.from.x) * t, y: t >= 1 ? seg.to.y : seg.from.y };
  }
  if (seg.kind === "step-before") {
    return { x: seg.from.x + (seg.to.x - seg.from.x) * t, y: t <= 0 ? seg.from.y : seg.to.y };
  }
  return {
    x: seg.from.x + (seg.to.x - seg.from.x) * t,
    y: seg.from.y + (seg.to.y - seg.from.y) * t,
  };
}

/** Evaluate data-space `y` and pixel `py` for a compiled series at data coordinate `targetX` (if covered by any segment). */
export function sampleSeriesAtDataX(
  geom: CompiledSeriesGeometry,
  targetX: number,
  yInvert: (py: number) => number,
): { x: number; y: number; dataY: number } | null {
  const eps = 1e-6;
  // Exact vertex hit first (prefers the final value on vertical step/jump boundaries)
  let exactMatch: ResolvedLinePoint | null = null;
  for (const run of geom.runs) {
    for (const pt of run.points) {
      if (Math.abs(pt.dataX - targetX) <= eps) exactMatch = pt;
    }
  }
  if (exactMatch) {
    return { x: exactMatch.x, y: exactMatch.y, dataY: exactMatch.dataY };
  }

  for (const run of geom.runs) {
    for (const seg of run.segments) {
      const lo = Math.min(seg.from.dataX, seg.to.dataX);
      const hi = Math.max(seg.from.dataX, seg.to.dataX);
      if (targetX < lo - eps || targetX > hi + eps) continue;
      const span = seg.to.dataX - seg.from.dataX;
      if (Math.abs(span) <= eps) continue;
      const frac = Math.max(0, Math.min(1, (targetX - seg.from.dataX) / span));

      if (seg.kind === "linear" || seg.kind === "step-after" || seg.kind === "step-before") {
        const pt = evalSegmentAtT(seg, frac);
        const dataY =
          seg.kind === "linear"
            ? seg.from.dataY + (seg.to.dataY - seg.from.dataY) * frac
            : seg.kind === "step-after"
              ? frac >= 1
                ? seg.to.dataY
                : seg.from.dataY
              : frac <= 0
                ? seg.from.dataY
                : seg.to.dataY;
        return { x: pt.x, y: pt.y, dataY };
      }

      // Binary search parameter t for x(t) = targetPx on monotonic Bezier curves
      const targetPx = seg.from.x + (seg.to.x - seg.from.x) * frac;
      const dir = seg.to.x >= seg.from.x ? 1 : -1;
      let a = 0;
      let b = 1;
      for (let iter = 0; iter < 14; iter++) {
        const mid = (a + b) / 2;
        const p = evalSegmentAtT(seg, mid);
        if ((p.x - targetPx) * dir < 0) a = mid;
        else b = mid;
      }
      const p = evalSegmentAtT(seg, (a + b) / 2);
      return { x: p.x, y: p.y, dataY: yInvert(p.y) };
    }
  }
  return null;
}

/** Evaluate data-space `x` and pixel `px` for a compiled vertical-profile series at data coordinate `targetY`. */
export function sampleSeriesAtDataY(
  geom: CompiledSeriesGeometry,
  targetY: number,
  xInvert: (px: number) => number,
): { x: number; y: number; dataX: number } | null {
  const eps = 1e-6;
  let exactMatch: ResolvedLinePoint | null = null;
  for (const run of geom.runs) {
    for (const pt of run.points) {
      if (Math.abs(pt.dataY - targetY) <= eps) exactMatch = pt;
    }
  }
  if (exactMatch) {
    return { x: exactMatch.x, y: exactMatch.y, dataX: exactMatch.dataX };
  }

  for (const run of geom.runs) {
    for (const seg of run.segments) {
      const lo = Math.min(seg.from.dataY, seg.to.dataY);
      const hi = Math.max(seg.from.dataY, seg.to.dataY);
      if (targetY < lo - eps || targetY > hi + eps) continue;
      const span = seg.to.dataY - seg.from.dataY;
      if (Math.abs(span) <= eps) continue;
      const frac = Math.max(0, Math.min(1, (targetY - seg.from.dataY) / span));

      if (seg.kind === "linear") {
        const pt = evalSegmentAtT(seg, frac);
        return { x: pt.x, y: pt.y, dataX: seg.from.dataX + (seg.to.dataX - seg.from.dataX) * frac };
      }

      const targetPy = seg.from.y + (seg.to.y - seg.from.y) * frac;
      const dir = seg.to.y >= seg.from.y ? 1 : -1;
      let a = 0;
      let b = 1;
      for (let iter = 0; iter < 14; iter++) {
        const mid = (a + b) / 2;
        const p = evalSegmentAtT(seg, mid);
        if ((p.y - targetPy) * dir < 0) a = mid;
        else b = mid;
      }
      const p = evalSegmentAtT(seg, (a + b) / 2);
      return { x: p.x, y: p.y, dataX: xInvert(p.x) };
    }
  }
  return null;
}
