import { useId, useMemo } from "react";
import { animatedDashArray } from "../charts/line/geometry";
import { computeKiceScatterLayout, type KiceScatterPointLayout, type KiceScatterSeriesLayout } from "../charts/scatter";
import { crisp, DefsRegistry, n } from "../core/svg";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceScatterSpec } from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { renderSvgChild, SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData, KiceTooltipRow } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

export interface KiceScatterChartProps extends KiceBaseReactProps {
  spec: KiceScatterSpec;
}

type ScatterMarkPayload =
  | { kind: "path"; series: KiceScatterSeriesLayout }
  | { kind: "cloud"; series: KiceScatterSeriesLayout }
  | { kind: "point"; point: KiceScatterPointLayout };

function scatterDataKey(spec: KiceScatterSpec): string {
  return JSON.stringify({
    s: spec.series.map((sr) => [sr.label, sr.connect, sr.closed, sr.points.map((p) => [p.x, p.y, p.size, p.label])]),
    xd: spec.xAxis?.domain,
    yd: spec.yAxis?.domain,
  });
}

function mergeHooks(spec: KiceScatterSpec, props: KiceBaseReactProps): KiceScatterSpec {
  if (!props.mathRenderer && !props.axisTitleRenderer) return spec;
  const merged: Partial<KiceTheme> = {
    ...resolveKiceTheme(spec.theme),
    ...(props.mathRenderer ? { mathRenderer: props.mathRenderer } : {}),
    ...(props.axisTitleRenderer ? { axisTitleRenderer: props.axisTitleRenderer } : {}),
  };
  return { ...spec, theme: merged };
}

export function KiceScatterChart(props: KiceScatterChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const dataKey = useMemo(() => scatterDataKey(spec), [spec]);
  const c = useKiceChart(props, { duration: 820, stagger: 45, dataKey });

  const layout = useMemo(() => {
    const effective = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    return computeKiceScatterLayout(effective, new DefsRegistry(prefix), false);
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const stg = c.motion.stagger ?? 45;
  const marks = useMemo<Mark<ScatterMarkPayload>[]>(() => {
    const out: Mark<ScatterMarkPayload>[] = [];
    const totalInteractive = Math.max(1, layout.interactivePoints.length);
    const ptStep = Math.min(stg, Math.max(8, 360 / totalInteractive));

    layout.series.forEach((s) => {
      if (s.trajectory) {
        out.push({
          key: `path:${s.key}`,
          to: [1],
          from: [0],
          enter: [0],
          exit: [0],
          delay: s.si * 120,
          data: { kind: "path", series: s },
        });
      }
      if (!s.interactive) {
        out.push({
          key: `cloud:${s.key}`,
          to: [1],
          from: [0],
          enter: [0],
          exit: [0],
          delay: s.si * 60,
          data: { kind: "cloud", series: s },
        });
      }
    });

    layout.interactivePoints.forEach((pt, idx) => {
      out.push({
        key: pt.key,
        to: [pt.px, pt.py, 1],
        from: [pt.px, pt.py, 0],
        enter: [pt.px, pt.py, 0],
        exit: [pt.px, pt.py, 0],
        delay: idx * ptStep,
        data: { kind: "point", point: pt },
      });
    });

    return out;
  }, [layout, stg]);

  const m = useMotion(marks, c.motion);

  const ptIndex = useMemo(() => new Map(layout.interactivePoints.map((pt, i) => [pt.key, i])), [layout.interactivePoints]);
  const events: KiceChartEvent[] = useMemo(
    () =>
      layout.interactivePoints.map((pt, i) => ({
        index: i,
        key: pt.key,
        category: pt.formattedX,
        label: pt.label,
        series: pt.seriesLabel || undefined,
        seriesIndex: pt.si,
        categoryIndex: pt.pi,
        value: pt.dataY,
        formatted: `(${pt.formattedX}, ${pt.formattedY})${pt.formattedSize ? ` · ${pt.formattedSize}` : ""}`,
      })),
    [layout.interactivePoints],
  );

  const activePt = c.active !== null ? layout.interactivePoints[c.active] ?? null : null;
  const hoveredSeries = c.interactiveLegend ? c.hoveredSeries : null;
  const multiSeries = layout.series.filter((s) => s.label).length > 1;

  // Map legend index -> source series index (since unnamed series are omitted from default legend)
  const legendSeriesMap = useMemo(
    () => layout.series.filter((s) => s.label).map((s) => s.si),
    [layout.series],
  );
  const highlightedSeriesIdx = hoveredSeries !== null ? (legendSeriesMap[hoveredSeries] ?? hoveredSeries) : null;

  let tip: KiceTooltipData | null = null;
  if (activePt) {
    const rows: KiceTooltipRow[] = [
      {
        label: layout.xAxisTitle,
        labelVoice: spec.xAxis?.labelVoice ?? "gothic",
        value: activePt.richX,
        marker: activePt.shape,
        strong: true,
      },
      {
        label: layout.yAxisTitle,
        labelVoice: spec.yAxis?.labelVoice ?? "gothic",
        value: activePt.richY,
        strong: true,
      },
    ];
    if (activePt.formattedSize !== undefined) {
      rows.push({
        label: layout.sizeTitle,
        labelVoice: "gothic",
        value: activePt.formattedSize,
        strong: false,
      });
    }
    tip = {
      x: activePt.px,
      y: activePt.py - activePt.radius,
      subtitle: multiSeries && activePt.seriesRichLabel ? activePt.seriesRichLabel : undefined,
      subtitleVoice: spec.legend?.voice ?? "gothic",
      title: activePt.richLabel,
      titleVoice: activePt.labelVoice,
      rows,
    };
  }

  const kind = layout.spec.title ? layout.spec.title.replace(/[〈〉]/g, "").trim() : "산점도";
  const desc =
    props.description ??
    `산점도. 점 ${layout.interactivePoints.length}개. ${layout.interactivePoints
      .slice(0, 6)
      .map((p) => `${p.label} (${p.formattedX}, ${p.formattedY})`)
      .join(", ")}`;

  const pointOpacity = (si: number, idx: number | undefined, exiting: boolean): number => {
    if (exiting) return 0.35;
    if (highlightedSeriesIdx !== null) return si === highlightedSeriesIdx ? 1 : 0.25;
    if (c.active !== null) return idx !== undefined && c.active === idx ? 1 : 0.34;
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

      {/* Live hover coordinate crosshairs to X and Y axes */}
      {activePt ? (
        <g className="kc-scatter-crosshair" style={{ pointerEvents: "none" }}>
          <line
            x1={crisp(layout.yAxisX)}
            y1={crisp(activePt.py)}
            x2={crisp(activePt.px)}
            y2={crisp(activePt.py)}
            stroke={layout.theme.inkMuted}
            strokeWidth={0.8}
            strokeDasharray="3 2.5"
            opacity={0.75}
          />
          <line
            x1={crisp(activePt.px)}
            y1={crisp(activePt.py)}
            x2={crisp(activePt.px)}
            y2={crisp(layout.xAxisY)}
            stroke={layout.theme.inkMuted}
            strokeWidth={0.8}
            strokeDasharray="3 2.5"
            opacity={0.75}
          />
        </g>
      ) : null}

      {/* Connected trajectory / cycle paths traced strictly in declared point order */}
      {layout.series.some((s) => s.trajectory) ? (
        <g className="kc-paths">
          {m.items.map((it) => {
            if (it.data.kind !== "path") return null;
            const s = it.data.series;
            if (!s.trajectory) return null;
            const prog = Math.max(0, Math.min(1, it.v[0] ?? 1));
            const pen = s.trajectory.totalLength * prog;
            const op = it.exiting ? 0.35 : highlightedSeriesIdx !== null ? (s.si === highlightedSeriesIdx ? 1 : 0.25) : 1;
            const sw = highlightedSeriesIdx === s.si ? s.strokeWidth + 0.6 : s.strokeWidth;
            return (
              <g key={it.key} className="kc-mark" opacity={n(op)}>
                {s.trajectory.pieces.map((piece, pi) => {
                  const drawn = Math.max(0, Math.min(piece.length, pen - piece.startOffset));
                  if (drawn <= 0.01 && prog < 0.999) return null;
                  const dash = prog >= 0.999 ? s.dashArray : animatedDashArray(s.dashArray, drawn, piece.length);
                  const showArrow = piece.hasEndArrow && Boolean(s.arrowId) && (prog >= 0.999 || drawn >= piece.length - 0.5);
                  return (
                    <path
                      key={pi}
                      d={piece.d}
                      fill="none"
                      stroke={s.strokeColor}
                      strokeWidth={sw}
                      strokeDasharray={dash}
                      markerEnd={showArrow ? `url(#${s.arrowId})` : undefined}
                    />
                  );
                })}
              </g>
            );
          })}
        </g>
      ) : null}

      {/* Non-interactive dense background point clouds (e.g. H-R star clusters) */}
      {layout.series.some((s) => !s.interactive) ? (
        <g className="kc-point-clouds" style={{ pointerEvents: "none" }}>
          {m.items.map((it) => {
            if (it.data.kind !== "cloud") return null;
            const s = it.data.series;
            const prog = Math.max(0, Math.min(1, it.v[0] ?? 1));
            const count = Math.round(s.points.length * prog);
            const op = highlightedSeriesIdx !== null ? (s.si === highlightedSeriesIdx ? 1 : 0.28) : 1;
            return (
              <g key={it.key} className="kc-mark" opacity={n(op)}>
                {s.points.slice(0, count).map((pt) => (pt.markerNode ? renderSvgChild(pt.markerNode, pt.key) : null))}
              </g>
            );
          })}
        </g>
      ) : null}

      {/* Interactive scatter / bubble points with spring pop-in & coordinate transition */}
      <g className="kc-points">
        {m.items.map((it) => {
          if (it.data.kind !== "point") return null;
          const pt = it.data.point;
          const [cx, cy, rawScale] = it.v;
          const s = Math.max(0, rawScale);
          if (s <= 0.01) return null;
          const idx = it.exiting ? undefined : ptIndex.get(it.key);
          const isDirectActive = idx !== undefined && c.active === idx;
          const hoverBoost = isDirectActive ? (pt.size !== undefined ? 1.12 : 1.32) : 1;
          const finalScale = s * hoverBoost;
          const op = pointOpacity(pt.si, idx, it.exiting);
          const dx = cx - pt.px;
          const dy = cy - pt.py;
          const transform =
            Math.abs(finalScale - 1) > 0.005 || Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05
              ? `translate(${n(cx)}, ${n(cy)}) scale(${n(finalScale)}) translate(${n(-pt.px)}, ${n(-pt.py)})`
              : undefined;

          return (
            <g
              key={it.key}
              className="kc-mark"
              opacity={n(op)}
              pointerEvents={it.exiting ? "none" : undefined}
              onPointerEnter={idx !== undefined ? (e) => c.setActive(idx, e.pointerType === "touch" ? "touch" : "pointer") : undefined}
              onClick={idx !== undefined ? () => c.click(idx) : undefined}
              style={{ cursor: props.onClick && idx !== undefined ? "pointer" : undefined }}
            >
              {!it.exiting ? (
                <circle cx={n(cx)} cy={n(cy)} r={Math.max(10, pt.radius + 4)} fill="transparent" />
              ) : null}
              <g transform={transform}>
                {pt.markerNode ? renderSvgChild(pt.markerNode, "mk") : null}
              </g>
              {isDirectActive ? (
                <circle
                  cx={n(cx)}
                  cy={n(cy)}
                  r={n(pt.radius * hoverBoost + (c.via === "keyboard" ? 4.5 : 3))}
                  fill="none"
                  stroke={layout.theme.ink}
                  strokeWidth={c.via === "keyboard" ? 1.8 : 1.1}
                  opacity={c.via === "keyboard" ? 1 : 0.7}
                  style={{ pointerEvents: "none" }}
                />
              ) : null}
            </g>
          );
        })}
      </g>

      <SvgAstList nodes={layout.overlayNodes} />

      {/* Point labels & leaders */}
      <g className="kc-point-labels" style={{ pointerEvents: "none" }}>
        {layout.interactivePoints.map((pt, idx) => {
          if (pt.labelNodes.length === 0) return null;
          const tr = m.get(pt.key);
          const s = tr ? Math.max(0, tr[2]) : 1;
          const fade = Math.min(1, s * 1.4);
          if (fade <= 0.01) return null;
          const op = fade * pointOpacity(pt.si, idx, false);
          return (
            <g key={`lbl-${pt.key}`} className="kc-mark" opacity={n(op)}>
              <SvgAstList nodes={pt.labelNodes} />
            </g>
          );
        })}
      </g>

      {layout.sizeLegendNode ? <SvgAstList nodes={[layout.sizeLegendNode]} /> : null}

      {layout.legend ? (
        <g className="kc-legend">
          {layout.legend.frameNode ? <SvgAstList nodes={[layout.legend.frameNode]} /> : null}
          {layout.legend.items.map((item) => {
            const canHighlight = c.interactiveLegend && item.index < legendSeriesMap.length;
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
