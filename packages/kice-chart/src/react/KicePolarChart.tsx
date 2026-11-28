import { useId, useMemo } from "react";
import { computeKicePolarLayout, type KicePolarSeriesLayout } from "../charts/polar";
import { DefsRegistry, n } from "../core/svg";
import { formatKiceNumber } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KicePolarSpec } from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

export interface KicePolarChartProps extends KiceBaseReactProps {
  spec: KicePolarSpec;
}

export function KicePolarChart(props: KicePolarChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const dataKey = useMemo(() => JSON.stringify({ a: spec.axes, s: spec.series, p: spec.panels }), [spec]);
  const c = useKiceChart(props, { duration: 850, stagger: 70, dataKey });

  const layout = useMemo(() => {
    const effective: KicePolarSpec =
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
    return computeKicePolarLayout(effective, new DefsRegistry(prefix), false);
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const stg = c.motion.stagger ?? 70;
  const marks = useMemo<Mark<KicePolarSeriesLayout>[]>(
    () =>
      layout.allSeries.map((s) => ({
        key: s.key,
        to: [1],
        from: [0],
        enter: [0],
        exit: [0],
        delay: s.pi * 80 + s.si * stg,
        data: s,
      })),
    [layout, stg],
  );

  const m = useMotion(marks, c.motion);

  const seriesIdx = useMemo(() => new Map(layout.allSeries.map((s, i) => [s.key, i])), [layout.allSeries]);
  const events: KiceChartEvent[] = useMemo(
    () =>
      layout.allSeries.map((s, i) => ({
        index: i,
        key: s.key,
        category: s.panelBadge || s.label,
        label: s.panelBadge ? `${s.panelBadge} · ${s.label}` : s.label,
        series: s.label,
        seriesIndex: s.si,
        categoryIndex: s.pi,
        value: s.points[0]?.value ?? null,
        formatted: s.points.map((pt) => `${pt.axisLabel} ${formatKiceNumber(pt.value)}`).join(", "),
      })),
    [layout.allSeries],
  );

  const activeSeries = c.active !== null ? layout.allSeries[c.active] ?? null : null;
  const hoveredLegend = c.interactiveLegend ? c.hoveredSeries : null;

  let tip: KiceTooltipData | null = null;
  if (activeSeries) {
    const topPt = activeSeries.points.reduce((best, pt) => (pt.y < best.y ? pt : best), activeSeries.points[0]);
    tip = {
      x: topPt ? topPt.x : activeSeries.cx,
      y: topPt ? topPt.y : activeSeries.cy,
      subtitle: activeSeries.panelBadge || undefined,
      title: activeSeries.richLabel,
      rows: activeSeries.points.map((pt) => ({
        label: pt.axisLabel,
        labelVoice: "gothic",
        value: formatKiceNumber(pt.value),
        lineStyle: activeSeries.lineStyle,
        strong: true,
      })),
    };
  }

  const kind = layout.spec.title ? layout.spec.title.replace(/[〈〉]/g, "").trim() : "방사축·극좌표 그래프";
  const desc = props.description ?? `방사축 그래프. ${layout.panels.length}개 패널, ${layout.axes.length}개 축(${layout.axes.join(", ")}).`;

  const itemsByPanel = new Map<number, typeof m.items>();
  for (const it of m.items) {
    const arr = itemsByPanel.get(it.data.pi) ?? [];
    arr.push(it);
    itemsByPanel.set(it.data.pi, arr);
  }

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

      {layout.panels.map((panel) => {
        const panelItems = itemsByPanel.get(panel.pi) ?? [];
        return (
          <g key={panel.pi} className="kc-polar-panel">
            <SvgAstList nodes={panel.frameNodes} />
            {panelItems.map((it) => {
              const s = it.data;
              const scale = Math.max(0, it.v[0] ?? 1);
              if (scale <= 0.01) return null;
              const idx = it.exiting ? undefined : seriesIdx.get(it.key);
              const isDirect = idx !== undefined && c.active === idx;
              const isLegendMatch = hoveredLegend !== null && s.si === hoveredLegend;
              const op = it.exiting
                ? 0.35
                : hoveredLegend !== null
                  ? isLegendMatch
                    ? 1
                    : 0.25
                  : activeSeries !== null && activeSeries.pi === s.pi
                    ? isDirect
                      ? 1
                      : 0.32
                    : 1;
              const tf = `translate(${n(s.cx)}, ${n(s.cy)}) scale(${n(scale)}) translate(${n(-s.cx)}, ${n(-s.cy)})`;
              const sw = isDirect || isLegendMatch ? layout.theme.stroke.dataLine + 0.9 : layout.theme.stroke.dataLine;

              return (
                <g
                  key={it.key}
                  className="kc-mark"
                  opacity={n(op)}
                  transform={tf}
                  pointerEvents={it.exiting ? "none" : undefined}
                  onPointerEnter={idx !== undefined ? (e) => c.setActive(idx, e.pointerType === "touch" ? "touch" : "pointer") : undefined}
                  onClick={idx !== undefined ? () => c.click(idx) : undefined}
                  style={{ cursor: props.onClick && idx !== undefined ? "pointer" : undefined }}
                >
                  {s.shape === "circle" ? (
                    <>
                      <circle cx={n(s.cx)} cy={n(s.cy)} r={n(s.circleR)} fill="none" stroke="transparent" strokeWidth={12} />
                      <circle
                        cx={n(s.cx)}
                        cy={n(s.cy)}
                        r={n(s.circleR)}
                        fill={s.fill}
                        fillOpacity={s.fill !== "none" ? s.fillOpacity : undefined}
                        stroke={layout.theme.ink}
                        strokeWidth={sw}
                        strokeDasharray={s.dashArray}
                      />
                    </>
                  ) : s.pathD ? (
                    <>
                      <path d={s.pathD} fill="none" stroke="transparent" strokeWidth={12} />
                      <path
                        d={s.pathD}
                        fill={s.fill}
                        fillOpacity={s.fill !== "none" ? s.fillOpacity : undefined}
                        stroke={layout.theme.ink}
                        strokeWidth={sw}
                        strokeDasharray={s.dashArray}
                        strokeLinejoin="round"
                      />
                    </>
                  ) : null}
                  {s.markerNodes.length > 0 ? <SvgAstList nodes={s.markerNodes} /> : null}
                </g>
              );
            })}
          </g>
        );
      })}

      {layout.legend ? (
        <g className="kc-legend">
          {layout.legend.frameNode ? <SvgAstList nodes={[layout.legend.frameNode]} /> : null}
          {layout.legend.items.map((item) => {
            const canHighlight = c.interactiveLegend;
            const dimLegend = hoveredLegend !== null && hoveredLegend !== item.index;
            return (
              <g
                key={item.index}
                className={canHighlight ? "kc-legend-item" : undefined}
                opacity={dimLegend ? 0.42 : 1}
                onPointerEnter={canHighlight ? () => c.setHoveredSeries(item.index) : undefined}
                onPointerLeave={canHighlight ? () => c.setHoveredSeries(null) : undefined}
              >
                <rect x={n(item.hitBox.x)} y={n(item.hitBox.y)} width={Math.max(0, n(item.hitBox.width))} height={Math.max(0, n(item.hitBox.height))} fill="transparent" />
                <SvgAstList nodes={item.nodes} />
              </g>
            );
          })}
        </g>
      ) : null}

      <SvgAstList nodes={layout.footerNodes} />
    </KiceChartFrame>
  );
}
