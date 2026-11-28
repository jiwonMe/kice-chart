import { useId, useMemo, type ReactNode } from "react";
import { computeKiceBarLayout, type KiceBarSegment } from "../charts/bar";
import { DefsRegistry, n } from "../core/svg";
import { formatKiceNumber } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceBarSpec } from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData, KiceTooltipRow } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

export interface KiceBarChartProps extends KiceBaseReactProps {
  spec: KiceBarSpec;
}

function barDataKey(spec: KiceBarSpec): string {
  return JSON.stringify({
    c: spec.categories,
    l: spec.layout ?? "grouped",
    o: spec.orientation ?? "vertical",
    s: spec.series.map((sr) => [sr.label, sr.values]),
    xd: spec.xAxis?.domain,
    yd: spec.yAxis?.domain,
    vb: spec.valueBreak?.domain,
  });
}

function mergeHooks(spec: KiceBarSpec, props: KiceBaseReactProps): KiceBarSpec {
  if (!props.mathRenderer && !props.axisTitleRenderer) return spec;
  const merged: Partial<KiceTheme> = {
    ...resolveKiceTheme(spec.theme),
    ...(props.mathRenderer ? { mathRenderer: props.mathRenderer } : {}),
    ...(props.axisTitleRenderer ? { axisTitleRenderer: props.axisTitleRenderer } : {}),
  };
  return { ...spec, theme: merged };
}

export function KiceBarChart(props: KiceBarChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const dataKey = useMemo(() => barDataKey(spec), [spec]);
  const c = useKiceChart(props, { duration: 750, stagger: 60, dataKey });

  const layout = useMemo(() => {
    const effective = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    return computeKiceBarLayout(effective, new DefsRegistry(prefix), false);
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const stg = c.motion.stagger ?? 60;
  const marks = useMemo<Mark<KiceBarSegment>[]>(
    () =>
      layout.segments.map((seg) => {
        const startEdge = layout.isStacked ? seg.p0 : seg.basePx;
        return {
          key: seg.key,
          to: [seg.pos, seg.thickness, seg.p0, seg.p1],
          from: [seg.pos, seg.thickness, startEdge, startEdge],
          enter: [seg.pos, seg.thickness, startEdge, startEdge],
          exit: [seg.pos, seg.thickness, startEdge, startEdge],
          delay: seg.ci * stg + seg.si * (layout.isStacked ? 70 : 30),
          data: seg,
        };
      }),
    [layout, stg],
  );

  const m = useMotion(marks, c.motion);

  const segIndex = useMemo(() => new Map(layout.segments.map((seg, i) => [seg.key, i])), [layout.segments]);
  const events: KiceChartEvent[] = useMemo(
    () =>
      layout.segments.map((seg, i) => ({
        index: i,
        key: seg.key,
        category: seg.category,
        label: seg.categoryLabel,
        series: layout.seriesLabels.length > 1 ? seg.seriesLabel : seg.seriesLabel || undefined,
        seriesIndex: seg.si,
        categoryIndex: seg.ci,
        value: seg.rawValue,
        displayValue: seg.value,
        formatted: seg.formatted,
      })),
    [layout],
  );

  const activeSeg = c.active !== null ? layout.segments[c.active] ?? null : null;
  const activeCat = activeSeg ? activeSeg.ci : null;
  const hoveredSeries = c.interactiveLegend ? c.hoveredSeries : null;
  const multiSeries = layout.seriesLabels.length > 1;

  // Compute tooltip for active bar (preserving SVG voice & inline math markup)
  let tip: KiceTooltipData | null = null;
  if (activeSeg) {
    const catVoice = layout.horizontal ? (spec.yAxis?.labelVoice ?? "gothic") : spec.xAxis?.labelVoice;
    const legendVoice = spec.legend?.voice ?? "gothic";
    const fmtVal = (raw: number, ci: number) => {
      const total = layout.percentTotals[ci] || 0;
      const pctVal = layout.isPercent && total > 0 ? (raw / total) * 100 : raw;
      const rawStr = formatKiceNumber(raw, undefined, layout.groupThousands);
      if (layout.isPercent) {
        const pctStr = `${formatKiceNumber(pctVal, 1)}%`;
        return layout.valueUnitRich ? `${rawStr} ${layout.valueUnitRich} (${pctStr})` : `${rawStr} (${pctStr})`;
      }
      return layout.valueUnitRich ? `${rawStr} ${layout.valueUnitRich}` : rawStr;
    };
    const rows: KiceTooltipRow[] = multiSeries
      ? layout.seriesRichLabels.map((sLabel, si) => {
          const raw = layout.values[si]?.[activeSeg.ci];
          const fill = layout.segments.find((s) => s.ci === activeSeg.ci && s.si === si)?.fill ?? layout.seriesFills[si];
          const valText = raw !== null && raw !== undefined && Number.isFinite(raw) ? fmtVal(raw, activeSeg.ci) : "−";
          return {
            label: sLabel,
            labelVoice: legendVoice,
            value: valText,
            fill,
            strong: si === activeSeg.si,
          };
        })
      : [
          {
            label: activeSeg.seriesRichLabel || "값",
            labelVoice: legendVoice,
            value: fmtVal(activeSeg.rawValue, activeSeg.ci),
            fill: activeSeg.fill,
            strong: true,
          },
        ];

    const tipX = layout.horizontal ? Math.max(activeSeg.p0, activeSeg.p1) : activeSeg.pos + activeSeg.thickness / 2;
    const tipY = layout.horizontal ? activeSeg.pos + activeSeg.thickness / 2 : Math.min(activeSeg.p0, activeSeg.p1);
    tip = {
      x: tipX,
      y: tipY,
      title: activeSeg.categoryRichLabel,
      titleVoice: catVoice,
      rows,
    };
  }

  const kind = layout.spec.title ? layout.spec.title.replace(/[〈〉]/g, "").trim() : "막대 차트";
  const desc =
    props.description ??
    `막대 차트. ${layout.categories.length}개 범주${multiSeries ? `, 계열 ${layout.seriesLabels.length}개(${layout.seriesLabels.join(", ")})` : ""}. ${layout.segments
      .slice(0, 8)
      .map((s) => `${s.categoryLabel}${multiSeries ? ` ${s.seriesLabel}` : ""} ${s.formatted}`)
      .join(", ")}`;

  const segmentOpacity = (seg: KiceBarSegment, exiting: boolean): number => {
    if (exiting) return 0.4;
    if (hoveredSeries !== null) return seg.si === hoveredSeries ? 1 : 0.32;
    if (activeCat !== null) return seg.ci === activeCat ? 1 : 0.38;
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

      {layout.connectors.length > 0 ? (
        <g className="kc-stack-connectors" aria-hidden="true">
          {layout.connectors.map((conn, idx) => {
            const fromV = m.get(conn.fromKey);
            const toV = m.get(conn.toKey);
            const tip1 = fromV ? fromV[3] : layout.horizontal ? conn.x1 : conn.y1;
            const tip2 = toV ? toV[3] : layout.horizontal ? conn.x2 : conn.y2;
            const op =
              hoveredSeries !== null
                ? conn.si === hoveredSeries
                  ? 1
                  : 0.25
                : activeCat !== null
                  ? activeCat === conn.fromCi || activeCat === conn.toCi
                    ? 0.9
                    : 0.3
                  : 1;
            return (
              <line
                key={`${conn.fromKey}-${conn.toKey}-${idx}`}
                className="kc-mark"
                x1={n(layout.horizontal ? tip1 : conn.fromEdge)}
                y1={n(layout.horizontal ? conn.fromEdge : tip1)}
                x2={n(layout.horizontal ? tip2 : conn.toPos)}
                y2={n(layout.horizontal ? conn.toPos : tip2)}
                stroke={conn.stroke}
                strokeWidth={conn.strokeWidth}
                strokeDasharray={conn.dashArray}
                opacity={op}
              />
            );
          })}
        </g>
      ) : null}

      <g className="kc-bars">
        {m.items.map((it) => {
          const seg = it.data;
          const [pos, thickness, p0, p1] = it.v;
          const idx = it.exiting ? undefined : segIndex.get(it.key);
          const length = Math.abs(p1 - p0);
          const minPx = Math.min(p0, p1);
          const rx = layout.horizontal ? minPx : pos;
          const ry = layout.horizontal ? pos : minPx;
          const rw = layout.horizontal ? length : thickness;
          const rh = layout.horizontal ? thickness : length;
          const isDirectActive = idx !== undefined && c.active === idx;
          const op = segmentOpacity(seg, it.exiting);

          const labelFade = it.exiting ? 0 : m.fade(seg.ci * stg + 320, 260);
          let labelEl: ReactNode = null;
          if (seg.labelNodes.length > 0 && labelFade > 0.001) {
            const deltaVal = seg.insideLabel ? (p0 + p1) / 2 - (seg.p0 + seg.p1) / 2 : p1 - seg.p1;
            const tx = layout.horizontal ? deltaVal : 0;
            const ty = layout.horizontal ? 0 : deltaVal;
            const transform = Math.abs(tx) > 0.05 || Math.abs(ty) > 0.05 ? `translate(${n(tx)}, ${n(ty)})` : undefined;
            labelEl = (
              <g className="kc-bar-label" opacity={n(labelFade)} transform={transform} style={{ pointerEvents: "none" }}>
                <SvgAstList nodes={seg.labelNodes} />
              </g>
            );
          }

          return (
            <g
              key={it.key}
              className="kc-mark"
              opacity={op}
              pointerEvents={it.exiting ? "none" : undefined}
              onPointerEnter={idx !== undefined ? (e) => c.setActive(idx, e.pointerType === "touch" ? "touch" : "pointer") : undefined}
              onClick={idx !== undefined ? () => c.click(idx) : undefined}
              style={{ cursor: props.onClick && idx !== undefined ? "pointer" : undefined }}
            >
              {!it.exiting ? (
                <rect
                  x={n(seg.hitBox.x)}
                  y={n(seg.hitBox.y)}
                  width={Math.max(0, n(seg.hitBox.width))}
                  height={Math.max(0, n(seg.hitBox.height))}
                  fill="transparent"
                />
              ) : null}
              {length > 0 ? (
                <rect
                  x={n(rx)}
                  y={n(ry)}
                  width={n(rw)}
                  height={n(rh)}
                  fill={seg.fill}
                  stroke={seg.stroke}
                  strokeWidth={isDirectActive ? Math.max(seg.strokeWidth + 0.6, 1.35) : seg.strokeWidth}
                />
              ) : null}
              {isDirectActive && c.via === "keyboard" && length > 0 ? (
                <rect
                  x={n(rx - 2)}
                  y={n(ry - 2)}
                  width={n(rw + 4)}
                  height={n(rh + 4)}
                  fill="none"
                  stroke={layout.theme.ink}
                  strokeWidth={1.8}
                  style={{ pointerEvents: "none" }}
                />
              ) : null}
              {labelEl}
            </g>
          );
        })}
      </g>

      <SvgAstList nodes={layout.overlayNodes} />

      {layout.legend ? (
        <g className="kc-legend">
          {layout.legend.frameNode ? <SvgAstList nodes={[layout.legend.frameNode]} /> : null}
          {layout.legend.items.map((item) => {
            const canHighlight = c.interactiveLegend && item.index < layout.seriesLabels.length;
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
