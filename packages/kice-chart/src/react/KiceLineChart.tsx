import { useId, useMemo, type PointerEvent as ReactPointerEvent } from "react";
import { animatedDashArray, computeKiceLineLayout, type KiceLineSeriesLayout } from "../charts/line";
import { crisp, DefsRegistry, n } from "../core/svg";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceLineSpec } from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { renderSvgChild, SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData, KiceTooltipRow } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

export interface KiceLineChartProps extends KiceBaseReactProps {
  spec: KiceLineSpec;
}

function lineDataKey(spec: KiceLineSpec): string {
  return JSON.stringify({
    s: spec.series.map((sr) => [sr.label, sr.curve, sr.points, sr.wave]),
    xd: spec.xAxis?.domain,
    yd: spec.yAxis?.domain,
  });
}

function mergeHooks(spec: KiceLineSpec, props: KiceBaseReactProps): KiceLineSpec {
  if (!props.mathRenderer && !props.axisTitleRenderer) return spec;
  const merged: Partial<KiceTheme> = {
    ...resolveKiceTheme(spec.theme),
    ...(props.mathRenderer ? { mathRenderer: props.mathRenderer } : {}),
    ...(props.axisTitleRenderer ? { axisTitleRenderer: props.axisTitleRenderer } : {}),
  };
  return { ...spec, theme: merged };
}

export function KiceLineChart(props: KiceLineChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const dataKey = useMemo(() => lineDataKey(spec), [spec]);
  const c = useKiceChart(props, { duration: 1000, stagger: 130, dataKey });

  const layout = useMemo(() => {
    const effective = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    return computeKiceLineLayout(effective, new DefsRegistry(prefix), false);
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const stg = c.motion.stagger ?? 130;
  const marks = useMemo<Mark<KiceLineSeriesLayout>[]>(
    () =>
      layout.series.map((s) => ({
        key: s.key,
        to: [1],
        from: [0],
        enter: [0],
        exit: [0],
        delay: s.si * stg,
        data: s,
      })),
    [layout, stg],
  );

  const m = useMotion(marks, c.motion);

  const events: KiceChartEvent[] = useMemo(
    () =>
      layout.stops.map((stop) => {
        const primary = stop.entries[0];
        return {
          index: stop.index,
          key: stop.key,
          category: stop.formattedX,
          label: stop.formattedX,
          series: stop.entries.length === 1 ? primary?.seriesLabel || undefined : undefined,
          seriesIndex: primary?.si,
          categoryIndex: stop.index,
          value: primary?.dataY ?? null,
          formatted:
            stop.entries.length === 1
              ? primary.formattedY
              : stop.entries.map((e) => (e.seriesLabel ? `${e.seriesLabel} ${e.formattedY}` : e.formattedY)).join(", "),
        };
      }),
    [layout.stops],
  );

  const activeStop = c.active !== null ? layout.stops[c.active] ?? null : null;
  const hoveredSeries = c.interactiveLegend ? c.hoveredSeries : null;
  const multiSeries = layout.series.length > 1;

  let tip: KiceTooltipData | null = null;
  if (activeStop) {
    const legendVoice = spec.legend?.voice ?? "gothic";
    const rows: KiceTooltipRow[] = activeStop.entries.map((entry) => ({
      label: entry.seriesRichLabel || (spec.yAxis?.label ? spec.yAxis.label.replace(/[\t\n]+/g, " ").trim() : "값"),
      labelVoice: legendVoice,
      value: entry.richY,
      lineStyle: entry.lineStyle,
      marker: entry.marker !== "none" ? entry.marker : "circle",
      strong: hoveredSeries === null ? !multiSeries || entry.si === 0 : hoveredSeries === entry.si,
    }));
    const minY = Math.min(...activeStop.entries.map((e) => e.py));
    tip = {
      x: activeStop.px,
      y: Math.max(layout.plot.y, minY),
      title: activeStop.richX,
      titleVoice: spec.xAxis?.labelVoice,
      rows,
    };
  }

  const kind = layout.spec.title ? layout.spec.title.replace(/[〈〉]/g, "").trim() : "선·운동 그래프";
  const desc =
    props.description ??
    `선 그래프. ${layout.series.length}개 계열, ${layout.stops.length}개 주요 지점. ${layout.stops
      .slice(0, 6)
      .map((st) => `${st.formattedX}: ${st.entries.map((e) => e.formattedY).join("/")}`)
      .join(", ")}`;

  // Compute Voronoi hit strips (vertical strips along X, or horizontal strips along Y for vertical depth/altitude profiles)
  const isVerticalHover = layout.hoverAxis === "y";
  const stopHitBands = useMemo(() => {
    const stops = layout.stops;
    const { x, y, w, h } = layout.plot;
    if (isVerticalHover) {
      const ordered = [...stops].sort((a, b) => a.py - b.py);
      return ordered.map((st, i) => {
        const top = i === 0 ? y - 6 : (ordered[i - 1].py + st.py) / 2;
        const bot = i === ordered.length - 1 ? y + h + 6 : (st.py + ordered[i + 1].py) / 2;
        return { index: st.index, x, y: top, width: w, height: Math.max(4, bot - top) };
      });
    }
    const ordered = [...stops].sort((a, b) => a.px - b.px);
    return ordered.map((st, i) => {
      const left = i === 0 ? x - 6 : (ordered[i - 1].px + st.px) / 2;
      const right = i === ordered.length - 1 ? x + w + 6 : (st.px + ordered[i + 1].px) / 2;
      return { index: st.index, x: left, y, width: Math.max(4, right - left), height: h };
    });
  }, [layout.stops, layout.plot, isVerticalHover]);

  const onOverlayPointerMove = (e: ReactPointerEvent<SVGRectElement>) => {
    if (layout.stops.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const coord = isVerticalHover
      ? layout.plot.y + ((e.clientY - rect.top) / rect.height) * layout.plot.h
      : layout.plot.x + ((e.clientX - rect.left) / rect.width) * layout.plot.w;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < layout.stops.length; i++) {
      const d = Math.abs((isVerticalHover ? layout.stops[i].py : layout.stops[i].px) - coord);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    if (best !== c.active) c.setActive(best, e.pointerType === "touch" ? "touch" : "pointer");
  };

  const seriesOpacity = (si: number, exiting: boolean): number => {
    if (exiting) return 0.35;
    if (hoveredSeries !== null) return si === hoveredSeries ? 1 : 0.25;
    return 1;
  };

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

      {/* Shaded areas under curves (fade in smoothly as path finishes tracing) */}
      {layout.series.some((s) => s.areaFill) ? (
        <g className="kc-areas">
          {m.items.map((it) => {
            const s = it.data;
            if (!s.areaFill) return null;
            const prog = Math.max(0, Math.min(1, it.v[0] ?? 1));
            const areaFade = prog <= 0.05 ? 0 : Math.min(1, (prog - 0.05) / 0.85);
            const op = seriesOpacity(s.si, it.exiting) * s.areaOpacity * areaFade;
            return (
              <g key={`area-${it.key}`} className="kc-mark" opacity={n(op)}>
                {s.geometry.runs.map((run, ri) =>
                  run.areaD ? <path key={ri} d={run.areaD} fill={s.areaFill!} stroke="none" /> : null,
                )}
              </g>
            );
          })}
        </g>
      ) : null}

      {/* Hover crosshair guide line (vertical for X-axis charts, horizontal for vertical depth/altitude profiles) */}
      {activeStop ? (
        isVerticalHover ? (
          <line
            className="kc-guide"
            x1={crisp(layout.plot.x)}
            y1={0}
            x2={crisp(layout.plot.x + layout.plot.w)}
            y2={0}
            stroke={layout.theme.inkMuted}
            strokeWidth={0.85}
            strokeDasharray="3 2.5"
            opacity={0.75}
            style={{ transform: `translateY(${crisp(activeStop.py)}px)`, pointerEvents: "none" }}
          />
        ) : (
          <line
            className="kc-guide"
            x1={0}
            y1={crisp(layout.plot.y)}
            x2={0}
            y2={crisp(layout.plot.y + layout.plot.h)}
            stroke={layout.theme.inkMuted}
            strokeWidth={0.85}
            strokeDasharray="3 2.5"
            opacity={0.75}
            style={{ transform: `translateX(${crisp(activeStop.px)}px)`, pointerEvents: "none" }}
          />
        )
      ) : null}

      {/* Data lines & jumps drawn strictly in declared SVG point order via progressive dasharray */}
      <g className="kc-lines">
        {m.items.map((it) => {
          const s = it.data;
          const prog = Math.max(0, Math.min(1, it.v[0] ?? 1));
          const penDist = s.geometry.totalLength * prog;
          const isEmphasized = hoveredSeries === s.si;
          const op = seriesOpacity(s.si, it.exiting);
          const sw = isEmphasized ? s.strokeWidth + 0.65 : s.strokeWidth;
          const detailFade = m.fade(s.si * stg + 260, 260);
          const lastRunIdx = s.geometry.runs.length - 1;

          return (
            <g key={it.key} className="kc-mark" opacity={n(op)}>
              {s.geometry.runs.map((run, ri) => {
                if (run.points.length <= 1) return null;
                const drawn = Math.max(0, Math.min(run.length, penDist - run.startOffset));
                if (drawn <= 0.01 && prog < 0.999) return null;
                const dash = prog >= 0.999 ? s.dashArray : animatedDashArray(s.dashArray, drawn, run.length);
                const showArrow = Boolean(s.arrowEndId) && ri === lastRunIdx && (prog >= 0.999 || drawn >= run.length - 0.5);
                return (
                  <path
                    key={ri}
                    d={run.pathD}
                    fill="none"
                    stroke={s.strokeColor}
                    strokeWidth={sw}
                    strokeDasharray={dash}
                    strokeLinejoin={s.lineJoin}
                    strokeLinecap={s.lineJoin === "round" ? "round" : "butt"}
                    markerEnd={showArrow ? `url(#${s.arrowEndId})` : undefined}
                  />
                );
              })}
              {s.geometry.jumps.map((jump, ji) => {
                const drawn = Math.max(0, Math.min(jump.length, penDist - jump.startOffset));
                if (drawn <= 0.01 && prog < 0.999) return null;
                const baseDash = jump.style === "dashed" ? layout.theme.gridDash : undefined;
                const dash = prog >= 0.999 ? baseDash : animatedDashArray(baseDash, drawn, jump.length);
                return (
                  <line
                    key={`j-${ji}`}
                    x1={n(jump.x1)}
                    y1={n(jump.y1)}
                    x2={n(jump.x2)}
                    y2={n(jump.y2)}
                    stroke={jump.style === "solid" ? s.strokeColor : layout.theme.ink}
                    strokeWidth={jump.style === "solid" ? sw : layout.theme.stroke.dropLine}
                    strokeDasharray={dash}
                  />
                );
              })}
              {s.milestoneNodes.length > 0 ? (
                <g opacity={n(detailFade)}>
                  <SvgAstList nodes={s.milestoneNodes} />
                </g>
              ) : null}
              {s.timedMarkers.length > 0 ? (
                <g>
                  {s.timedMarkers.map((tm, mi) => {
                    const reached = prog >= 0.999 || (prog > 0.005 && penDist >= tm.arcOffset - 0.5);
                    if (!reached) return null;
                    return renderSvgChild(tm.node, `tm-${mi}`);
                  })}
                </g>
              ) : null}
            </g>
          );
        })}
      </g>

      {/* Area labels & direct curve labels */}
      {layout.series.some((s) => s.areaLabelNodes.length > 0 || s.directLabelNodes.length > 0) ? (
        <g className="kc-direct-labels">
          {layout.series.map((s) => {
            const labelOp = seriesOpacity(s.si, false) * m.fade(s.si * stg + 320, 260);
            const canHighlight = c.interactiveLegend && multiSeries;
            return (
              <g
                key={`dl-${s.si}`}
                className="kc-mark"
                opacity={n(labelOp)}
                onPointerEnter={canHighlight ? () => c.setHoveredSeries(s.si) : undefined}
                onPointerLeave={canHighlight ? () => c.setHoveredSeries(null) : undefined}
                style={{ cursor: canHighlight ? "pointer" : undefined }}
              >
                <SvgAstList nodes={s.areaLabelNodes} />
                <SvgAstList nodes={s.directLabelNodes} />
              </g>
            );
          })}
        </g>
      ) : null}

      <SvgAstList nodes={layout.overlayNodes} />

      {/* Active hover/keyboard highlight dots on every series at the active stop */}
      {activeStop ? (
        <g className="kc-line-active-dots" style={{ pointerEvents: "none" }}>
          {activeStop.entries.map((entry) => {
            const op = hoveredSeries !== null && hoveredSeries !== entry.si ? 0.3 : 1;
            return (
              <g key={entry.si} opacity={op}>
                <circle
                  cx={n(entry.px)}
                  cy={n(entry.py)}
                  r={4.2}
                  fill={entry.strokeColor}
                  stroke={layout.theme.paper}
                  strokeWidth={1.8}
                />
                {c.via === "keyboard" ? (
                  <circle
                    cx={n(entry.px)}
                    cy={n(entry.py)}
                    r={7.5}
                    fill="none"
                    stroke={layout.theme.ink}
                    strokeWidth={1.6}
                  />
                ) : null}
              </g>
            );
          })}
        </g>
      ) : null}

      {/* Transparent hit-test strips + continuous pointer tracking over the plot */}
      {layout.stops.length > 0 ? (
        <g className="kc-line-hits">
          {stopHitBands.map((band) => (
            <rect
              key={band.index}
              className="kc-line-hit"
              x={n(band.x)}
              y={n(band.y)}
              width={n(band.width)}
              height={n(band.height)}
              fill="transparent"
              onPointerEnter={(e) => c.setActive(band.index, e.pointerType === "touch" ? "touch" : "pointer")}
              onClick={() => c.click(band.index)}
              style={{ cursor: props.onClick ? "pointer" : undefined }}
            />
          ))}
          <rect
            x={n(layout.plot.x)}
            y={n(layout.plot.y)}
            width={n(layout.plot.w)}
            height={n(layout.plot.h)}
            fill="transparent"
            pointerEvents="none"
            onPointerMove={onOverlayPointerMove}
          />
        </g>
      ) : null}

      {/* Interactive legend */}
      {layout.legend ? (
        <g className="kc-legend">
          {layout.legend.frameNode ? <SvgAstList nodes={[layout.legend.frameNode]} /> : null}
          {layout.legend.items.map((item) => {
            const canHighlight = c.interactiveLegend && item.index < layout.series.length;
            const dimLegend = hoveredSeries !== null && hoveredSeries !== item.index;
            return (
              <g
                key={item.index}
                className={canHighlight ? "kc-legend-item" : undefined}
                opacity={dimLegend ? 0.42 : 1}
                onPointerEnter={canHighlight ? () => c.setHoveredSeries(item.index) : undefined}
                onPointerLeave={canHighlight ? () => c.setHoveredSeries(null) : undefined}
              >
                {canHighlight ? (
                  <rect
                    x={n(item.hitBox.x)}
                    y={n(item.hitBox.y)}
                    width={Math.max(0, n(item.hitBox.width))}
                    height={Math.max(0, n(item.hitBox.height))}
                    fill="transparent"
                  />
                ) : null}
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
