/**
 * Zero-dependency scales and KICE-friendly nice tick computation.
 * Compatible with ztd-charts's scale semantics plus explicit tick steps,
 * reversed domains (depth / astronomical magnitude), and minor ticks.
 */

export interface LinearScale {
  (v: number): number;
  domain: [number, number];
  range: [number, number];
  invert: (px: number) => number;
  ticks: (count?: number) => number[];
}

export interface BandScale {
  (key: string): number | undefined;
  center: (key: string) => number | undefined;
  domain: string[];
  range: [number, number];
  bandwidth: number;
  step: number;
  indexOf: (key: string) => number;
}

export function niceStep(span: number, count: number): number {
  if (!(span > 0) || !Number.isFinite(span)) return 1;
  const raw = span / Math.max(1, count);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  const k = m >= 7.071 ? 10 : m >= 3.162 ? 5 : m >= 1.414 ? 2 : 1;
  return k * p;
}

export function ticksFor(d0: number, d1: number, count = 5, step?: number): number[] {
  const lo = Math.min(d0, d1);
  const hi = Math.max(d0, d1);
  const s = step && step > 0 ? step : niceStep(hi - lo, count);
  const out: number[] = [];
  const start = Math.ceil(lo / s - 1e-9) * s;
  for (let v = start, i = 0; v <= hi + s * 1e-9 && i < 200; v += s, i++) {
    const val = Number((Math.round(v / s) * s).toPrecision(12));
    out.push(Object.is(val, -0) ? 0 : val);
  }
  return d0 <= d1 ? out : out.reverse();
}

export function niceDomain(min: number, max: number, count = 5, opts: { zero?: boolean; step?: number } = {}): [number, number] {
  let lo = min;
  let hi = max;
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  if (opts.zero !== false) {
    if (lo > 0) lo = 0;
    if (hi < 0) hi = 0;
  }
  if (lo === hi) return lo === 0 ? [0, 1] : lo > 0 ? [0, lo * 1.25] : [lo * 1.25, 0];
  const s = opts.step && opts.step > 0 ? opts.step : niceStep(hi - lo, count);
  return [Math.floor(lo / s + 1e-9) * s, Math.ceil(hi / s - 1e-9) * s];
}

export function scaleLinear(domain: [number, number], range: [number, number]): LinearScale {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
  const f = ((v: number) => r0 + (v - d0) * k) as LinearScale;
  f.domain = domain;
  f.range = range;
  f.invert = (px: number) => (k === 0 ? d0 : d0 + (px - r0) / k);
  f.ticks = (count = 5) => ticksFor(d0, d1, count);
  return f;
}

export function scaleLog(domain: [number, number], range: [number, number]): LinearScale {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const l0 = Math.log10(Math.max(1e-12, d0));
  const l1 = Math.log10(Math.max(1e-12, d1));
  const k = l1 === l0 ? 0 : (r1 - r0) / (l1 - l0);
  const f = ((v: number) => (v > 0 ? r0 + (Math.log10(v) - l0) * k : NaN)) as LinearScale;
  f.domain = domain;
  f.range = range;
  f.invert = (px: number) => Math.pow(10, k === 0 ? l0 : l0 + (px - r0) / k);
  f.ticks = () => {
    const lo = Math.min(l0, l1);
    const hi = Math.max(l0, l1);
    const out: number[] = [];
    for (let e = Math.ceil(lo - 1e-9); e <= Math.floor(hi + 1e-9); e++) {
      out.push(Number(Math.pow(10, e).toPrecision(12)));
    }
    return d0 <= d1 ? out : out.reverse();
  };
  return f;
}

export function scaleBand(domain: readonly string[], range: [number, number], paddingInner = 0.25, paddingOuter = 0.25): BandScale {
  const items = [...domain];
  const n = items.length;
  const [r0, r1] = range;
  const span = r1 - r0;
  const denom = Math.max(1, n - paddingInner + 2 * paddingOuter);
  const step = n === 0 ? 0 : span / denom;
  const bandwidth = Math.max(0, step * (1 - paddingInner));
  const start = r0 + step * paddingOuter;
  const index = new Map<string, number>();
  items.forEach((k, i) => index.set(k, i));
  const f = ((key: string) => {
    const i = index.get(key);
    return i === undefined ? undefined : start + i * step;
  }) as BandScale;
  f.center = (key: string) => {
    const x = f(key);
    return x === undefined ? undefined : x + bandwidth / 2;
  };
  f.domain = items;
  f.range = range;
  f.bandwidth = bandwidth;
  f.step = step;
  f.indexOf = (key: string) => index.get(key) ?? -1;
  return f;
}

/** Generate minor tick positions between consecutive major ticks */
export function minorTicksBetween(majorTicks: readonly number[], subdivisions: number): number[] {
  if (subdivisions <= 1 || majorTicks.length < 2) return [];
  const out: number[] = [];
  for (let i = 0; i < majorTicks.length - 1; i++) {
    const a = majorTicks[i];
    const b = majorTicks[i + 1];
    for (let s = 1; s < subdivisions; s++) {
      out.push(a + ((b - a) * s) / subdivisions);
    }
  }
  return out;
}

/** Compute extent of finite numbers */
export function extent(values: readonly number[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return lo <= hi ? [lo, hi] : [0, 1];
}
