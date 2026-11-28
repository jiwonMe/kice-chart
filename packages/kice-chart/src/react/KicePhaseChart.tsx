import { useId, useMemo } from "react";
import { animatedDashArray } from "../charts/line/geometry";
import { computeKicePhaseLayout, type KicePhaseCurveLayout, type KicePhasePointLayout } from "../charts/phase";
import { crisp, DefsRegistry, n } from "../core/svg";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KicePhaseSpec } from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { renderSvgChild, SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

export interface KicePhaseChartProps extends KiceBaseReactProps {
  spec: KicePhaseSpec;
}

type PhaseMarkPayload =
  | { kind: "curve"; curve: KicePhaseCurveLayout }
  | { kind: "point"; point: KicePhasePointLayout };

export function KicePhaseChart(props: KicePhaseChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const dataKey = useMemo(() => JSON.stringify({ c: spec.curves, p: spec.points, r: spec.regions }), [spec]);
  const c = useKiceChart(props, { duration: 920, stagger: 120, dataKey });

  const layout = useMemo(() => {
    const effective: KicePhaseSpec =
      mathRenderer || axisTitleRenderer
        ? {
            ...spec,
            theme: {
              ...resolveKiceTheme(spec.theme),
              ...(mathRenderer ? { mathRenderer } : {}),
              ...(axisTitleRenderer ? { axisTitleRenderer } : {}),
            } as Partial<KiceTheme>,
          }
        : spec;
    return computeKicePhaseLayout(effective, new DefsRegistry(prefix), false);
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const stg = c.motion.stagger ?? 120;
  const marks = useMemo<Mark<PhaseMarkPayload>[]>(() => {
    const out: Mark<PhaseMarkPayload>[] = layout.curves.map((cv) => ({
      key: cv.key,
      to: [1],
      from: [0],
      enter: [0],
      exit: [0],
      delay: cv.ci * stg,
      data: { kind: "curve", curve: cv },
    }));
    layout.points.forEach((pt, idx) => {
      out.push({
        key: pt.key,
        to: [1],
        from: [0],
        enter: [0],
        exit: [0],
        delay: layout.curves.length * stg + idx * 70,
        data: { kind: "point", point: pt },
      });
    });
    return out;
  }, [layout, stg]);

  const m = useMotion(marks, c.motion);

  // Interactive events: state points first, then phase boundary curves
  const nPts = layout.points.length;
  const events: KiceChartEvent[] = useMemo(() => {
    const out: KiceChartEvent[] = layout.points.map((pt, i) => ({
      index: i,
      key: pt.key,
      category: pt.formattedX,
      label: pt.label,
      value: pt.dataY,
      formatted: `(${pt.formattedX}, ${pt.formattedY})`,
    }));
    layout.curves.forEach((cv, j) => {
      out.push({
        index: nPts + j,
        key: cv.key,
        category: cv.label,
        label: cv.label,
        value: null,
        formatted: cv.label,
      });
    });
    return out;
  }, [layout, nPts]);

  const activePt = c.active !== null && c.active < nPts ? layout.points[c.active] ?? null : null;
  const activeCurve = c.active !== null && c.active >= nPts ? layout.curves[c.active - nPts] ?? null : null;

  let tip: KiceTooltipData | null = null;
  if (activePt) {
    tip = {
      x: activePt.px,
      y: activePt.py - 6,
      title: activePt.richLabel,
      rows: [
        { label: layout.xAxisTitle, labelVoice: "gothic", value: activePt.richX, marker: activePt.shape, strong: true },
        { label: layout.yAxisTitle, labelVoice: "gothic", value: activePt.richY, strong: true },
      ],
    };
  } else if (activeCurve) {
    tip = {
      x: activeCurve.midX,
      y: activeCurve.midY,
      title: activeCurve.richLabel,
      titleVoice: "gothic",
      rows: [{ label: "상 경계", labelVoice: "gothic", value: activeCurve.richLabel, lineStyle: activeCurve.lineStyle, strong: true }],
    };
  }

  const kind = layout.spec.title ? layout.spec.title.replace(/[〈〉]/g, "").trim() : "상평형 그림";
  const desc = props.description ?? `상평형 그림. 상 경계 곡선 ${layout.curves.length}개, 상태점 ${layout.points.length}개.`;

  return (
    <KiceChartFrame
      c={c}
      width={layout.width}
      height={layout.height}
      theme={layout.theme}
      kind={kind}
      ariaLabel={props.ariaLabel}
      description={desc}
      events={events}
      tip={tip}
      renderTip={props.tooltip}
      defs={layout.defsNodes}
      className={className}
      style={style}
    >
      <SvgAstList nodes={layout.headerNodes} />
      <SvgAstList nodes={layout.underlayNodes} />

      {/* Live coordinate crosshairs for hovered state point */}
      {activePt ? (
        <g className="kc-phase-crosshair" style={{ pointerEvents: "none" }}>
          <line x1={crisp(layout.plot.x)} y1={crisp(activePt.py)} x2={crisp(activePt.px)} y2={crisp(activePt.py)} stroke={layout.theme.inkMuted} strokeWidth={0.8} strokeDasharray="3 2.5" opacity={0.75} />
          <line x1={crisp(activePt.px)} y1={crisp(activePt.py)} x2={crisp(activePt.px)} y2={crisp(layout.plot.y + layout.plot.h)} stroke={layout.theme.inkMuted} strokeWidth={0.8} strokeDasharray="3 2.5" opacity={0.75} />
        </g>
      ) : null}

      {/* Phase boundary curves traced in declared order */}
      <g className="kc-phase-curves">
        {m.items.map((it) => {
          if (it.data.kind !== "curve") return null;
          const cv = it.data.curve;
          const prog = Math.max(0, Math.min(1, it.v[0] ?? 1));
          const drawn = cv.length * prog;
          if (drawn <= 0.01 && prog < 0.999) return null;
          const dash = prog >= 0.999 ? cv.dashArray : animatedDashArray(cv.dashArray, drawn, cv.length);
          const idx = nPts + cv.ci;
          const isDirect = c.active === idx;
          const op = it.exiting ? 0.35 : activeCurve !== null && !isDirect ? 0.35 : 1;
          return (
            <g
              key={it.key}
              className="kc-mark"
              opacity={n(op)}
              onPointerEnter={(e) => c.setActive(idx, e.pointerType === "touch" ? "touch" : "pointer")}
              onClick={() => c.click(idx)}
              style={{ cursor: props.onClick ? "pointer" : undefined }}
            >
              <path d={cv.pathD} fill="none" stroke="transparent" strokeWidth={12} />
              <path
                d={cv.pathD}
                fill="none"
                stroke={layout.theme.ink}
                strokeWidth={isDirect ? cv.strokeWidth + 0.85 : cv.strokeWidth}
                strokeDasharray={dash}
                strokeLinecap="round"
              />
            </g>
          );
        })}
      </g>

      {/* Phase region names (고체, 액체, 기체) */}
      {layout.regions.length > 0 ? (
        <g className="kc-phase-regions" opacity={n(m.fade(220, 280))} style={{ pointerEvents: "none" }}>
          {layout.regions.map((r) => renderSvgChild(r.node, r.key))}
        </g>
      ) : null}

      {/* State points */}
      {layout.points.length > 0 ? (
        <g className="kc-phase-points">
          {m.items.map((it) => {
            if (it.data.kind !== "point") return null;
            const pt = it.data.point;
            const s = Math.max(0, it.v[0] ?? 1);
            if (s <= 0.01) return null;
            const isDirect = c.active === pt.pi;
            const scale = s * (isDirect ? 1.3 : 1);
            const op = it.exiting ? 0.35 : activePt !== null && !isDirect ? 0.35 : 1;
            const tf = `translate(${n(pt.px)}, ${n(pt.py)}) scale(${n(scale)}) translate(${n(-pt.px)}, ${n(-pt.py)})`;
            return (
              <g
                key={it.key}
                className="kc-mark"
                opacity={n(op)}
                onPointerEnter={(e) => c.setActive(pt.pi, e.pointerType === "touch" ? "touch" : "pointer")}
                onClick={() => c.click(pt.pi)}
                style={{ cursor: props.onClick ? "pointer" : undefined }}
              >
                <circle cx={n(pt.px)} cy={n(pt.py)} r={11} fill="transparent" />
                <g transform={tf}>{pt.markerNode ? renderSvgChild(pt.markerNode, "mk") : null}</g>
                {pt.labelNode ? renderSvgChild(pt.labelNode, "lbl") : null}
                {isDirect ? (
                  <circle cx={n(pt.px)} cy={n(pt.py)} r={c.via === "keyboard" ? 8 : 6.5} fill="none" stroke={layout.theme.ink} strokeWidth={c.via === "keyboard" ? 1.8 : 1.1} style={{ pointerEvents: "none" }} />
                ) : null}
              </g>
            );
          })}
        </g>
      ) : null}

      <SvgAstList nodes={layout.overlayNodes} />
      <SvgAstList nodes={layout.footerNodes} />
    </KiceChartFrame>
  );
}
