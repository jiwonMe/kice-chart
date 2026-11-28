import { useId, useMemo } from "react";
import { computeKiceComboLayout, type KiceComboBarSeg } from "../charts/combo";
import { lineDashArray, renderMarker } from "../core/patterns";
import { DefsRegistry, n } from "../core/svg";
import { formatKiceNumber } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceComboSpec } from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { renderSvgChild, SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData, KiceTooltipRow } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

export interface KiceComboChartProps extends KiceBaseReactProps {
  spec: KiceComboSpec;
}

function comboDataKey(spec: KiceComboSpec): string {
  return JSON.stringify({
    c: spec.categories,
    bl: spec.barLayout ?? "grouped",
    b: spec.bars.map((sr) => [sr.label, sr.values, sr.axis]),
    l: spec.lines.map((sr) => [sr.label, sr.values, sr.axis]),
    y1: spec.yAxis?.domain,
    y2: spec.y2Axis?.domain,
  });
}

function mergeHooks(spec: KiceComboSpec, props: KiceBaseReactProps): KiceComboSpec {
  if (!props.mathRenderer && !props.axisTitleRenderer) return spec;
  const merged: Partial<KiceTheme> = {
    ...resolveKiceTheme(spec.theme),
    ...(props.mathRenderer ? { mathRenderer: props.mathRenderer } : {}),
    ...(props.axisTitleRenderer ? { axisTitleRenderer: props.axisTitleRenderer } : {}),
  };
  return { ...spec, theme: merged };
}

export function KiceComboChart(props: KiceComboChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const dataKey = useMemo(() => comboDataKey(spec), [spec]);
  const c = useKiceChart(props, { duration: 750, stagger: 55, dataKey });

  const layout = useMemo(() => {
    const effective = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    return computeKiceComboLayout(effective, new DefsRegistry(prefix), false);
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const stg = c.motion.stagger ?? 55;
  const marks = useMemo<Mark<KiceComboBarSeg>[]>(
    () =>
      layout.barSegs.map((seg) => {
        const startEdge = layout.stacked ? seg.p0 : seg.basePx;
        return {
          key: seg.key,
          to: [seg.x, seg.width, seg.p0, seg.p1],
          from: [seg.x, seg.width, startEdge, startEdge],
          enter: [seg.x, seg.width, startEdge, startEdge],
          exit: [seg.x, seg.width, startEdge, startEdge],
          delay: seg.ci * stg + seg.si * (layout.stacked ? 70 : 30),
          data: seg,
        };
      }),
    [layout, stg],
  );

  const m = useMotion(marks, c.motion);

  const barIndex = useMemo(() => new Map(layout.barSegs.map((s, i) => [s.key, i])), [layout.barSegs]);
  const nBars = layout.barSegs.length;

  const events: KiceChartEvent[] = useMemo(() => {
    const out: KiceChartEvent[] = layout.barSegs.map((seg, i) => ({
      index: i,
      key: seg.key,
      category: seg.category,
      label: seg.categoryLabel,
      series: seg.seriesLabel,
      seriesIndex: seg.si,
      categoryIndex: seg.ci,
      value: seg.rawValue,
      formatted: seg.formatted,
    }));
    layout.linePoints.forEach((pt, j) => {
      out.push({
        index: nBars + j,
        key: pt.key,
        category: pt.category,
        label: pt.categoryLabel,
        series: pt.seriesLabel,
        seriesIndex: pt.li,
        categoryIndex: pt.ci,
        value: pt.value,
        formatted: pt.formatted,
      });
    });
    return out;
  }, [layout, nBars]);

  const activeBar = c.active !== null && c.active < nBars ? layout.barSegs[c.active] ?? null : null;
  const activePt = c.active !== null && c.active >= nBars ? layout.linePoints[c.active - nBars] ?? null : null;
  const activeCat = activeBar ? activeBar.ci : activePt ? activePt.ci : null;

  // Default legend order in kice-combo is [...lines, ...bars]
  const nLineSeries = layout.lineSeriesMeta.length;
  const hoveredLegend = c.interactiveLegend ? c.hoveredSeries : null;
  const hoveredLineSeries = hoveredLegend !== null && hoveredLegend < nLineSeries ? hoveredLegend : null;
  const hoveredBarSeries = hoveredLegend !== null && hoveredLegend >= nLineSeries ? hoveredLegend - nLineSeries : null;

  let tip: KiceTooltipData | null = null;
  if (activeCat !== null) {
    const legendVoice = spec.legend?.voice ?? "gothic";
    const rows: KiceTooltipRow[] = [
      ...layout.barSeriesMeta.map((bm, si) => {
        const val = layout.barValues[si]?.[activeCat];
        const txt = val !== null && val !== undefined && Number.isFinite(val) ? (bm.richUnit ? `${formatKiceNumber(val)} ${bm.richUnit}` : formatKiceNumber(val)) : "−";
        return {
          label: bm.richLabel,
          labelVoice: legendVoice,
          value: txt,
          fill: bm.fill,
          strong: activeBar?.si === si,
        };
      }),
      ...layout.lineSeriesMeta.map((lm, li) => {
        const val = layout.lineValues[li]?.[activeCat];
        const txt = val !== null && val !== undefined && Number.isFinite(val) ? (lm.richUnit ? `${formatKiceNumber(val)} ${lm.richUnit}` : formatKiceNumber(val)) : "−";
        return {
          label: lm.richLabel,
          labelVoice: legendVoice,
          value: txt,
          lineStyle: lm.lineStyle,
          marker: lm.marker,
          strong: activePt?.li === li,
        };
      }),
    ];

    const ys = [
      ...layout.barSegs.filter((s) => s.ci === activeCat).map((s) => Math.min(s.p0, s.p1)),
      ...layout.linePoints.filter((p) => p.ci === activeCat).map((p) => p.y),
    ];
    tip = {
      x: layout.categoryCenters[activeCat] ?? layout.plot.x,
      y: ys.length ? Math.min(...ys) : layout.plot.y,
      title: layout.categoryRichLabels[activeCat] ?? "",
      titleVoice: spec.xAxis?.labelVoice,
      rows,
    };
  }

  const kind = layout.spec.title ? layout.spec.title.replace(/[〈〉]/g, "").trim() : "막대·선 복합 차트";
  const desc =
    props.description ??
    `복합 차트. ${layout.categories.length}개 범주, 막대 ${layout.barSeriesMeta.length}개 계열, 선 ${layout.lineSeriesMeta.length}개 계열.`;

  const lineFade = m.fade(Math.max(0, layout.categories.length - 1) * stg + 280, 320);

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

      <g className="kc-bars">
        {m.items.map((it) => {
          const seg = it.data;
          const [bx, bw, p0, p1] = it.v;
          const idx = it.exiting ? undefined : barIndex.get(it.key);
          const h = Math.abs(p1 - p0);
          const yTop = Math.min(p0, p1);
          const isDirectActive = idx !== undefined && c.active === idx;
          const op = it.exiting
            ? 0.4
            : hoveredBarSeries !== null
              ? seg.si === hoveredBarSeries
                ? 1
                : 0.3
              : hoveredLineSeries !== null
                ? 0.3
                : activeCat !== null
                  ? seg.ci === activeCat
                    ? 1
                    : 0.38
                  : 1;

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
              {h > 0 ? (
                <rect
                  x={n(bx)}
                  y={n(yTop)}
                  width={n(bw)}
                  height={n(h)}
                  fill={seg.fill}
                  stroke={seg.stroke}
                  strokeWidth={isDirectActive ? Math.max(seg.strokeWidth + 0.6, 1.35) : seg.strokeWidth}
                />
              ) : null}
              {isDirectActive && c.via === "keyboard" && h > 0 ? (
                <rect
                  x={n(bx - 2)}
                  y={n(yTop - 2)}
                  width={n(bw + 4)}
                  height={n(h + 4)}
                  fill="none"
                  stroke={layout.theme.ink}
                  strokeWidth={1.8}
                  style={{ pointerEvents: "none" }}
                />
              ) : null}
            </g>
          );
        })}
      </g>

      {layout.zeroLineNode ? <SvgAstList nodes={[layout.zeroLineNode]} /> : null}

      <g className="kc-lines" opacity={n(lineFade)}>
        {layout.lineSeries.map((ls) => {
          const seriesOp =
            hoveredLineSeries !== null
              ? ls.li === hoveredLineSeries
                ? 1
                : 0.25
              : hoveredBarSeries !== null
                ? 0.28
                : 1;
          return (
            <g key={`ls-${ls.li}`} className="kc-mark" opacity={seriesOp}>
              {ls.pathD ? (
                <path
                  d={ls.pathD}
                  fill="none"
                  stroke={layout.theme.ink}
                  strokeWidth={layout.theme.stroke.dataLine}
                  strokeDasharray={lineDashArray(ls.lineStyle)}
                  strokeLinejoin="round"
                  style={{ pointerEvents: "none" }}
                />
              ) : null}
              {ls.points.map((pt) => {
                const ptIdx = nBars + layout.linePoints.indexOf(pt);
                const isDirectActive = c.active === ptIdx;
                const isCatActive = activeCat === pt.ci;
                const ptOp = activeCat !== null && !isCatActive ? 0.38 : 1;
                const r = isDirectActive ? pt.markerRadius + 1.3 : pt.markerRadius;
                const mk = ls.marker !== "none" ? renderMarker(ls.marker, pt.x, pt.y, r, layout.theme) : null;
                return (
                  <g
                    key={pt.key}
                    className="kc-mark"
                    opacity={ptOp}
                    onPointerEnter={(e) => c.setActive(ptIdx, e.pointerType === "touch" ? "touch" : "pointer")}
                    onClick={() => c.click(ptIdx)}
                    style={{ cursor: props.onClick ? "pointer" : undefined }}
                  >
                    <circle cx={n(pt.x)} cy={n(pt.y)} r={9} fill="transparent" />
                    {mk ? renderSvgChild(mk, "mk") : null}
                    {isDirectActive && c.via === "keyboard" ? (
                      <circle cx={n(pt.x)} cy={n(pt.y)} r={r + 4} fill="none" stroke={layout.theme.ink} strokeWidth={1.8} style={{ pointerEvents: "none" }} />
                    ) : null}
                  </g>
                );
              })}
            </g>
          );
        })}
      </g>

      <SvgAstList nodes={layout.overlayNodes} />

      {layout.legend ? (
        <g className="kc-legend">
          {layout.legend.frameNode ? <SvgAstList nodes={[layout.legend.frameNode]} /> : null}
          {layout.legend.items.map((item) => {
            const totalSeries = layout.lineSeriesMeta.length + layout.barSeriesMeta.length;
            const canHighlight = c.interactiveLegend && !spec.legend?.items && item.index < totalSeries;
            const dimLegend = hoveredLegend !== null && hoveredLegend !== item.index;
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
