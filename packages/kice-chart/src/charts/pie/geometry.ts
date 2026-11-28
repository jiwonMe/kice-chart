import { n } from "../../core/svg";
import type { KicePieSlice } from "../../spec/types";

export function polar(cx: number, cy: number, r: number, degFromTop: number): { x: number; y: number } {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

export function annularArcPath(cx: number, cy: number, rInner: number, rOuter: number, startDeg: number, endDeg: number): string {
  const sweep = endDeg - startDeg;
  if (sweep >= 360 - 1e-10) {
    // Full circle split into two 180° arcs
    const p1 = polar(cx, cy, rOuter, startDeg);
    const p2 = polar(cx, cy, rOuter, startDeg + 180);
    if (rInner <= 0.1) {
      return `M ${n(p1.x)} ${n(p1.y)} A ${n(rOuter)} ${n(rOuter)} 0 1 1 ${n(p2.x)} ${n(p2.y)} A ${n(rOuter)} ${n(rOuter)} 0 1 1 ${n(p1.x)} ${n(p1.y)} Z`;
    }
    const q1 = polar(cx, cy, rInner, startDeg);
    const q2 = polar(cx, cy, rInner, startDeg + 180);
    return `M ${n(p1.x)} ${n(p1.y)} A ${n(rOuter)} ${n(rOuter)} 0 1 1 ${n(p2.x)} ${n(p2.y)} A ${n(rOuter)} ${n(rOuter)} 0 1 1 ${n(p1.x)} ${n(p1.y)} Z M ${n(q1.x)} ${n(q1.y)} A ${n(rInner)} ${n(rInner)} 0 1 0 ${n(q2.x)} ${n(q2.y)} A ${n(rInner)} ${n(rInner)} 0 1 0 ${n(q1.x)} ${n(q1.y)} Z`;
  }

  const large = sweep > 180 ? 1 : 0;
  const o0 = polar(cx, cy, rOuter, startDeg);
  const o1 = polar(cx, cy, rOuter, endDeg);

  if (rInner <= 0.1) {
    return `M ${n(cx)} ${n(cy)} L ${n(o0.x)} ${n(o0.y)} A ${n(rOuter)} ${n(rOuter)} 0 ${large} 1 ${n(o1.x)} ${n(o1.y)} Z`;
  }
  const i1 = polar(cx, cy, rInner, endDeg);
  const i0 = polar(cx, cy, rInner, startDeg);
  return [
    `M ${n(o0.x)} ${n(o0.y)}`,
    `A ${n(rOuter)} ${n(rOuter)} 0 ${large} 1 ${n(o1.x)} ${n(o1.y)}`,
    `L ${n(i1.x)} ${n(i1.y)}`,
    `A ${n(rInner)} ${n(rInner)} 0 ${large} 0 ${n(i0.x)} ${n(i0.y)}`,
    "Z",
  ].join(" ");
}


/** Normalize independently per ring. Skip zeros rather than drawing a spurious radius. */
export function sectors(slices: readonly KicePieSlice[], from: number) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  let cumulative = 0;
  return slices.flatMap((slice, index) => {
    if (!(slice.value > 0)) return [];
    const start = from + 360 * (cumulative / total);
    cumulative += slice.value;
    const end = from + 360 * (cumulative / total);
    return [{ slice, index, start, end, mid: (start + end) / 2 }];
  });
}

/** Visible extruded wall: intersect sector with the front half (outside) or back half (hole). */
export function wallPaths(x: number, y: number, r: number, start: number, end: number, depth: number, inside: boolean) {
  const paths: string[] = [];
  const first = inside ? -90 : 90;
  for (let a = first + 360 * Math.floor((start - first) / 360); a < end; a += 360) {
    const s = Math.max(start, a), e = Math.min(end, a + 180);
    if (e <= s) continue;
    const p = polar(x, y, r, s), q = polar(x, y, r, e);
    paths.push(`M ${n(p.x)} ${n(p.y)} A ${n(r)} ${n(r)} 0 0 1 ${n(q.x)} ${n(q.y)} v ${n(depth)} A ${n(r)} ${n(r)} 0 0 0 ${n(p.x)} ${n(p.y + depth)} Z`);
  }
  return paths;
}
