/**
 * Connected trajectory & cycle path compiler for `kice-scatter`
 * (두 변수 좌표의 변화 경로 / 상태 경로·순환선).
 * Tracks cumulative arc offsets in declared point order so interactive animations
 * trace paths sequentially using `animatedDashArray`.
 */

import { n } from "../../core/svg";
import type { KiceScatterPoint } from "../../spec/types";

export interface CompiledScatterPathPiece {
  d: string;
  startOffset: number;
  length: number;
  hasEndArrow: boolean;
}

export interface CompiledScatterTrajectory {
  pieces: CompiledScatterPathPiece[];
  /** Cumulative arc offset at each source point index */
  pointOffsets: number[];
  totalLength: number;
}

function quadLen(ax: number, ay: number, cx: number, cy: number, bx: number, by: number, steps = 10): number {
  let len = 0;
  let px = ax;
  let py = ay;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * ax + 2 * u * t * cx + t * t * bx;
    const y = u * u * ay + 2 * u * t * cy + t * t * by;
    len += Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  return len;
}

export function compileScatterTrajectory(
  mapped: readonly { pt: KiceScatterPoint; px: number; py: number }[],
  opts: { closed?: boolean; arrows?: boolean },
): CompiledScatterTrajectory {
  const pieces: CompiledScatterPathPiece[] = [];
  const pointOffsets: number[] = [];
  if (mapped.length < 2) {
    return { pieces, pointOffsets: mapped.map(() => 0), totalLength: 0 };
  }

  const segs = opts.closed ? [...mapped, mapped[0]] : mapped;
  let cursor = 0;

  for (let i = 0; i < segs.length - 1; i++) {
    if (i < mapped.length) pointOffsets[i] = cursor;
    const a = segs[i];
    const b = segs[i + 1];
    const bulge = a.pt.curveBulge ?? 0;

    if (Math.abs(bulge) > 0.2) {
      const dx = b.px - a.px;
      const dy = b.py - a.py;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const ctrlX = (a.px + b.px) / 2 + nx * bulge;
      const ctrlY = (a.py + b.py) / 2 + ny * bulge;

      if (opts.arrows) {
        // De Casteljau split at t=0.5 so midpoint arrowhead aligns with exact curve tangent
        const q0x = (a.px + ctrlX) / 2;
        const q0y = (a.py + ctrlY) / 2;
        const q1x = (ctrlX + b.px) / 2;
        const q1y = (ctrlY + b.py) / 2;
        const midX = (q0x + q1x) / 2;
        const midY = (q0y + q1y) / 2;
        const l1 = quadLen(a.px, a.py, q0x, q0y, midX, midY);
        const l2 = quadLen(midX, midY, q1x, q1y, b.px, b.py);
        pieces.push({
          d: `M ${n(a.px)} ${n(a.py)} Q ${n(q0x)} ${n(q0y)} ${n(midX)} ${n(midY)}`,
          startOffset: cursor,
          length: l1,
          hasEndArrow: true,
        });
        cursor += l1;
        pieces.push({
          d: `M ${n(midX)} ${n(midY)} Q ${n(q1x)} ${n(q1y)} ${n(b.px)} ${n(b.py)}`,
          startOffset: cursor,
          length: l2,
          hasEndArrow: false,
        });
        cursor += l2;
      } else {
        const l = quadLen(a.px, a.py, ctrlX, ctrlY, b.px, b.py);
        pieces.push({
          d: `M ${n(a.px)} ${n(a.py)} Q ${n(ctrlX)} ${n(ctrlY)} ${n(b.px)} ${n(b.py)}`,
          startOffset: cursor,
          length: l,
          hasEndArrow: false,
        });
        cursor += l;
      }
    } else if (opts.arrows) {
      const midX = (a.px + b.px) / 2;
      const midY = (a.py + b.py) / 2;
      const half = Math.hypot(b.px - a.px, b.py - a.py) / 2;
      pieces.push({
        d: `M ${n(a.px)} ${n(a.py)} L ${n(midX)} ${n(midY)}`,
        startOffset: cursor,
        length: half,
        hasEndArrow: true,
      });
      cursor += half;
      pieces.push({
        d: `M ${n(midX)} ${n(midY)} L ${n(b.px)} ${n(b.py)}`,
        startOffset: cursor,
        length: half,
        hasEndArrow: false,
      });
      cursor += half;
    } else {
      const l = Math.hypot(b.px - a.px, b.py - a.py);
      pieces.push({
        d: `M ${n(a.px)} ${n(a.py)} L ${n(b.px)} ${n(b.py)}`,
        startOffset: cursor,
        length: l,
        hasEndArrow: false,
      });
      cursor += l;
    }
  }
  if (!opts.closed && mapped.length > 0) {
    pointOffsets[mapped.length - 1] = cursor;
  }

  return { pieces, pointOffsets, totalLength: cursor };
}
