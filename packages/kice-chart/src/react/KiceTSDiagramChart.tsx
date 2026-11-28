import { useId, useMemo } from "react";
import { animatedDashArray } from "../charts/line/geometry";
import { computeKiceTSDiagramLayout, type KiceTSPointLayout, type KiceTSSeriesLayout } from "../charts/tsDiagram";
import { crisp, DefsRegistry, n } from "../core/svg";
import { formatKiceNumber } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceTSDiagramSpec } from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { renderSvgChild, SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

export interface KiceTSDiagramChartProps extends KiceBaseReactProps {
  spec: KiceTSDiagramSpec;
}

type TSMarkPayload =
  | { kind: "track"; series: KiceTSSeriesLayout }
  | { kind: "point"; point: KiceTSPointLayout };

export function KiceTSDiagramChart(props: KiceTSDiagramChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const dataKey = useMemo(() => JSON.stringify({ s: spec.series, i: spec.isopycnals }), [spec]);
  const c = useKiceChart(props, { duration: 920, stagger: 40, dataKey });

  const layout = useMemo(() => {
    const effective: KiceTSDiagramSpec =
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
    return computeKiceTSDiagramLayout(effective, new DefsRegistry(prefix), false);
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const marks = useMemo<Mark<TSMarkPayload>[]>(() => {
    const out: Mark<TSMarkPayload>[] = [];
    layout.series.forEach((s) => {
      if (s.pathD) {
        out.push({ key: s.key, to: [1], from: [0], enter: [0], exit: [0], delay: s.si * 120, data: { kind: "track", series: s } });
      }
    });
    const step = Math.min(40, Math.max(8, 360 / Math.max(1, layout.allPoints.length)));
    layout.allPoints.forEach((pt, idx) => {
      out.push({ key: pt.key, to: [1], from: [0], enter: [0], exit: [0], delay: idx * step, data: { kind: "point", point: pt } });
    });
    return out;
  }, [layout]);

  const m = useMotion(marks, c.motion);

  const ptIdx = useMemo(() => new Map(layout.allPoints.map((pt, i) => [pt.key, i])), [layout.allPoints]);
  const events: KiceChartEvent[] = useMemo(
    () =>
      layout.allPoints.map((pt, i) => ({
        index: i,
        key: pt.key,
        category: pt.seriesLabel,
        label: pt.label,
        series: pt.seriesLabel,
        seriesIndex: pt.si,
        categoryIndex: pt.pi,
        value: pt.sigmaT,
        formatted: `${formatKiceNumber(pt.salinity, 1)} psu · ${formatKiceNumber(pt.temp, 1)} ℃ · σt ${formatKiceNumber(pt.sigmaT, 2)}`,
      })),
    [layout.allPoints],
  );

  const activePt = c.active !== null ? layout.allPoints[c.active] ?? null : null;

  let tip: KiceTooltipData | null = null;
  if (activePt) {
    const rho = 1000 + activePt.sigmaT;
    tip = {
      x: activePt.px,
      y: activePt.py - activePt.radius,
      subtitle: layout.series.length > 1 ? activePt.seriesLabel : undefined,
      subtitleVoice: "gothic",
      title: activePt.richLabel,
      rows: [
        { label: "염분", labelVoice: "gothic", value: `${formatKiceNumber(activePt.salinity, 1)} psu`, marker: activePt.shape, strong: true },
        { label: "수온", labelVoice: "gothic", value: `${formatKiceNumber(activePt.temp, 1)} ℃`, strong: true },
        { label: "밀도 (σ_t)", labelVoice: "gothic", value: `${formatKiceNumber(rho, 2)} kg/m^3 (${formatKiceNumber(activePt.sigmaT, 2)})`, strong: false },
      ],
    };
  }

  const kind = layout.spec.title ? layout.spec.title.replace(/[〈〉]/g, "").trim() : "수온·염분도";
  const desc = props.description ?? `수온·염분도. 관측점 ${layout.allPoints.length}개, 등밀도선 ${layout.isopycnalPaths.length}개.`;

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

      <g className="kc-ts-isopycnals" clipPath={`url(#${layout.clipId})`} opacity={n(m.fade(0, 320))}>
        {layout.isopycnalPaths.map((iso) => (
          <path key={iso.sigma} d={iso.d} fill="none" stroke={layout.theme.ink} strokeWidth={0.75} strokeDasharray="3 2.2" />
        ))}
      </g>
      <g opacity={n(m.fade(120, 260))}>
        <SvgAstList nodes={layout.isopycnalLabelNodes} />
      </g>

      {/* Live T/S coordinate crosshairs */}
      {activePt ? (
        <g className="kc-ts-crosshair" style={{ pointerEvents: "none" }}>
          <line x1={crisp(layout.plot.x)} y1={crisp(activePt.py)} x2={crisp(activePt.px)} y2={crisp(activePt.py)} stroke={layout.theme.inkMuted} strokeWidth={0.8} strokeDasharray="3 2.5" opacity={0.75} />
          <line x1={crisp(activePt.px)} y1={crisp(activePt.py)} x2={crisp(activePt.px)} y2={crisp(layout.plot.y + layout.plot.h)} stroke={layout.theme.inkMuted} strokeWidth={0.8} strokeDasharray="3 2.5" opacity={0.75} />
        </g>
      ) : null}

      <g className="kc-ts-points">
        {m.items.map((it) => {
          if (it.data.kind === "track") {
            const s = it.data.series;
            if (!s.pathD) return null;
            const prog = Math.max(0, Math.min(1, it.v[0] ?? 1));
            const drawn = s.pathLength * prog;
            if (drawn <= 0.01 && prog < 0.999) return null;
            const dash = prog >= 0.999 ? s.dashArray : animatedDashArray(s.dashArray, drawn, s.pathLength);
            const op = activePt !== null && activePt.si !== s.si ? 0.35 : 1;
            return (
              <path
                key={it.key}
                className="kc-mark"
                d={s.pathD}
                fill="none"
                stroke={layout.theme.ink}
                strokeWidth={1.5}
                strokeDasharray={dash}
                opacity={n(op)}
              />
            );
          }
          const pt = it.data.point;
          const s = Math.max(0, it.v[0] ?? 1);
          if (s <= 0.01) return null;
          const idx = it.exiting ? undefined : ptIdx.get(it.key);
          const isDirect = idx !== undefined && c.active === idx;
          const op = it.exiting ? 0.35 : activePt !== null && !isDirect ? 0.35 : 1;
          const scale = s * (isDirect ? 1.35 : 1);
          const tf = `translate(${n(pt.px)}, ${n(pt.py)}) scale(${n(scale)}) translate(${n(-pt.px)}, ${n(-pt.py)})`;
          return (
            <g
              key={it.key}
              className="kc-mark"
              opacity={n(op)}
              onPointerEnter={idx !== undefined ? (e) => c.setActive(idx, e.pointerType === "touch" ? "touch" : "pointer") : undefined}
              onClick={idx !== undefined ? () => c.click(idx) : undefined}
              style={{ cursor: props.onClick && idx !== undefined ? "pointer" : undefined }}
            >
              <circle cx={n(pt.px)} cy={n(pt.py)} r={9} fill="transparent" />
              <g transform={tf}>{pt.markerNode ? renderSvgChild(pt.markerNode, "mk") : null}</g>
              {isDirect ? (
                <circle cx={n(pt.px)} cy={n(pt.py)} r={pt.radius * 1.4 + 3} fill="none" stroke={layout.theme.ink} strokeWidth={1.4} style={{ pointerEvents: "none" }} />
              ) : null}
            </g>
          );
        })}
      </g>

      <g className="kc-ts-labels" opacity={n(m.fade(220, 260))} style={{ pointerEvents: "none" }}>
        {layout.allPoints.map((pt) => (pt.labelNodes.length ? <SvgAstList key={`l-${pt.key}`} nodes={pt.labelNodes} /> : null))}
      </g>

      <SvgAstList nodes={layout.overlayNodes} />
      <SvgAstList nodes={layout.footerNodes} />
    </KiceChartFrame>
  );
}
