import { useId, useMemo } from "react";
import { computeKicePieLayout, type KicePieSliceLayout } from "../charts/pie";
import { annularArcPath, polar, wallPaths } from "../charts/pie/geometry";
import { DefsRegistry, n } from "../core/svg";
import { formatKiceNumber } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KicePiePlateSpec, KicePieSpec } from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData, KiceTooltipRow } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

export interface KicePieChartProps extends KiceBaseReactProps {
  spec: KicePieSpec | KicePiePlateSpec;
}

function pieDataKey(spec: KicePieSpec | KicePiePlateSpec): string {
  const plots = "plots" in spec ? spec.plots : [spec];
  return JSON.stringify(
    plots.map((p) => ({
      s: p.slices.map((sl) => [sl.label, sl.value, sl.explode]),
      o: p.outerSlices?.map((sl) => [sl.label, sl.value, sl.explode]),
      sa: p.startAngle,
      ir: p.innerRadiusRatio,
      rb: p.ringBoundaryRatio,
    })),
  );
}

function mergeHooks(spec: KicePieSpec | KicePiePlateSpec, props: KiceBaseReactProps): KicePieSpec | KicePiePlateSpec {
  if (!props.mathRenderer && !props.axisTitleRenderer) return spec;
  const merged: Partial<KiceTheme> = {
    ...resolveKiceTheme(spec.theme),
    ...(props.mathRenderer ? { mathRenderer: props.mathRenderer } : {}),
    ...(props.axisTitleRenderer ? { axisTitleRenderer: props.axisTitleRenderer } : {}),
  };
  return { ...spec, theme: merged };
}

export function KicePieChart(props: KicePieChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const dataKey = useMemo(() => pieDataKey(spec), [spec]);
  const c = useKiceChart(props, { duration: 950, stagger: 0, dataKey });

  const layout = useMemo(() => {
    const effective = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    return computeKicePieLayout(effective, new DefsRegistry(prefix), false);
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const marks = useMemo<Mark<KicePieSliceLayout | null>[]>(() => {
    const out: Mark<KicePieSliceLayout | null>[] = layout.allSlices.map((s) => ({
      key: s.key,
      to: [s.relStartDeg, s.relEndDeg],
      from: [s.relStartDeg, s.relEndDeg],
      enter: [s.relStartDeg, s.relStartDeg],
      exit: [s.relMidDeg, s.relMidDeg],
      data: s,
    }));
    layout.plots.forEach((pl) => {
      out.push({
        key: `__sweep:${pl.pi}`,
        to: [360],
        from: [0],
        delay: pl.pi * 90,
        data: null,
      });
    });
    return out;
  }, [layout]);

  const m = useMotion(marks, { ...c.motion, stagger: 0 });
  const D = c.motion.duration ?? 950;

  const sliceIndex = useMemo(() => new Map(layout.allSlices.map((s, i) => [s.key, i])), [layout.allSlices]);
  const events: KiceChartEvent[] = useMemo(
    () =>
      layout.allSlices.map((s, i) => ({
        index: i,
        key: s.key,
        category: s.plotTitle || s.label,
        label: s.plotTitle ? `${s.plotTitle} · ${s.label}` : s.label,
        series: s.outer ? "바깥 고리" : undefined,
        seriesIndex: s.legendIndex ?? s.sliceIndex,
        categoryIndex: s.pi,
        value: s.value,
        displayValue: s.pct,
        formatted: `${formatKiceNumber(s.pct, 1)}% (${formatKiceNumber(s.value)}${layout.unit ? ` ${layout.unit}` : ""})`,
      })),
    [layout],
  );

  const activeSlice = c.active !== null ? layout.allSlices[c.active] ?? null : null;
  const hoveredLegend = c.interactiveLegend ? c.hoveredSeries : null;
  const hasSharedLegend = layout.plots.length > 1 && layout.legend !== null;

  let tip: KiceTooltipData | null = null;
  if (activeSlice) {
    const { x: ex, y: ey } = polar(activeSlice.cx, activeSlice.cy, activeSlice.explode, activeSlice.midDeg);
    const tipR = activeSlice.outer ? activeSlice.rOut * 0.92 : activeSlice.rOut * 0.84;
    const anchor = polar(ex, ey, tipR, activeSlice.midDeg);
    const isAlreadyPct = Math.abs(activeSlice.ringTotal - 100) < 0.05 && layout.unit === "%";
    const rows: KiceTooltipRow[] = isAlreadyPct
      ? [
          {
            label: "비중",
            value: `${formatKiceNumber(activeSlice.value)}%`,
            fill: activeSlice.fill,
            strong: true,
          },
        ]
      : [
          {
            label: "값",
            value: layout.unit ? `${formatKiceNumber(activeSlice.value)} ${layout.unit}` : formatKiceNumber(activeSlice.value),
            fill: activeSlice.fill,
            strong: true,
          },
          {
            label: "비중",
            value: `${formatKiceNumber(activeSlice.pct, 1)}%`,
            strong: false,
          },
        ];

    tip = {
      x: anchor.x,
      y: anchor.y,
      subtitle: activeSlice.plotRichTitle || undefined,
      subtitleVoice: activeSlice.plotTitleVoice,
      title: activeSlice.richLabel,
      titleVoice: activeSlice.labelVoice,
      rows,
    };
  }

  const kind = layout.spec.title ? layout.spec.title.replace(/[〈〉]/g, "").trim() : "원·도넛 차트";
  const desc =
    props.description ??
    `원·도넛 차트. ${layout.plots.length}개 도판, ${layout.allSlices.length}개 항목. ${layout.allSlices
      .slice(0, 8)
      .map((s) => `${s.label} ${formatKiceNumber(s.pct, 1)}%`)
      .join(", ")}`;

  // Group motion slice items by plot index
  const itemsByPlot = new Map<number, { key: string; v: number[]; data: KicePieSliceLayout; exiting: boolean }[]>();
  for (const it of m.items) {
    if (!it.data) continue;
    const arr = itemsByPlot.get(it.data.pi) ?? [];
    arr.push(it as { key: string; v: number[]; data: KicePieSliceLayout; exiting: boolean });
    itemsByPlot.set(it.data.pi, arr);
  }

  const sliceOpacity = (s: KicePieSliceLayout, exiting: boolean, idx: number | undefined): number => {
    if (exiting) return 0.45;
    if (hoveredLegend !== null) {
      return s.legendIndex === hoveredLegend ? 1 : 0.32;
    }
    if (activeSlice !== null) {
      if (idx !== undefined && c.active === idx) return 1;
      if (s.pi === activeSlice.pi) return 0.38;
      if (hasSharedLegend && activeSlice.legendIndex !== null) {
        return s.legendIndex === activeSlice.legendIndex ? 1 : 0.48;
      }
      return 1;
    }
    return 1;
  };

  const slicePullPx = (s: KicePieSliceLayout, exiting: boolean, idx: number | undefined): number => {
    if (exiting) return 0;
    const basePull = Math.min(5, Math.max(2.5, s.rOut * 0.065));
    if (hoveredLegend !== null && s.legendIndex === hoveredLegend) return basePull * 0.85;
    if (idx !== undefined && c.active === idx) return basePull;
    return 0;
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
      <SvgAstList nodes={layout.ruleNodes} />

      {layout.plots.map((pl) => {
        const sweep = m.get(`__sweep:${pl.pi}`)?.[0] ?? 360;
        const plotItems = itemsByPlot.get(pl.pi) ?? [];
        const chromeFade = m.fade(pl.pi * 90, 240);

        return (
          <g key={pl.pi} className="kc-pie-plot">
            {/* 3D extruded walls (sweep and pull out in sync with slice faces) */}
            {pl.depth > 0 ? (
              <g className="kc-pie-walls" aria-hidden="true">
                {plotItems.map((it) => {
                  const s = it.data;
                  const a0 = s.plotStartDeg + Math.min(it.v[0], sweep);
                  const a1 = s.plotStartDeg + Math.min(it.v[1], sweep);
                  if (a1 - a0 <= 0.05) return null;
                  const idx = it.exiting ? undefined : sliceIndex.get(it.key);
                  const { x, y } = polar(s.cx, s.cy, s.explode, (a0 + a1) / 2);
                  const pull = slicePullPx(s, it.exiting, idx);
                  const rad = ((((a0 + a1) / 2) - 90) * Math.PI) / 180;
                  const dx = Math.cos(rad) * pull;
                  const dy = Math.sin(rad) * pull;
                  const op = sliceOpacity(s, it.exiting, idx);
                  const wallDs: string[] = [];
                  if (s.hasOuterWall) wallDs.push(...wallPaths(x, y, s.rOut, a0, a1, s.depth, false));
                  if (s.hasInnerWall) wallDs.push(...wallPaths(x, y, s.rIn, a0, a1, s.depth, true));
                  if (wallDs.length === 0) return null;
                  return (
                    <g
                      key={`w-${it.key}`}
                      className="kc-pie-slice"
                      opacity={op}
                      style={{ transform: pull ? `translate(${n(dx)}px, ${n(dy)}px)` : undefined, pointerEvents: "none" }}
                    >
                      {wallDs.map((d, wi) => (
                        <path
                          key={wi}
                          d={d}
                          fill={s.fill}
                          stroke={s.stroke}
                          strokeWidth={s.strokeWidth}
                          strokeLinejoin="round"
                        />
                      ))}
                    </g>
                  );
                })}
              </g>
            ) : null}

            {/* Pie / Donut slice faces */}
            <g className="kc-pie-slices">
              {plotItems.map((it) => {
                const s = it.data;
                const a0 = s.plotStartDeg + Math.min(it.v[0], sweep);
                const a1 = s.plotStartDeg + Math.min(it.v[1], sweep);
                if (a1 - a0 <= 0.05) return null;
                const idx = it.exiting ? undefined : sliceIndex.get(it.key);
                const mid = (a0 + a1) / 2;
                const { x, y } = polar(s.cx, s.cy, s.explode, mid);
                const d = annularArcPath(x, y, s.rIn, s.rOut, a0, a1);
                const isDirectActive = idx !== undefined && c.active === idx;
                const pull = slicePullPx(s, it.exiting, idx);
                const rad = ((mid - 90) * Math.PI) / 180;
                const dx = Math.cos(rad) * pull;
                const dy = Math.sin(rad) * pull;
                const op = sliceOpacity(s, it.exiting, idx);

                return (
                  <path
                    key={it.key}
                    className="kc-mark kc-pie-slice"
                    d={d}
                    fill={s.fill}
                    stroke={s.stroke}
                    strokeWidth={isDirectActive ? Math.max(s.strokeWidth + 0.65, 1.5) : s.strokeWidth}
                    strokeLinejoin="round"
                    opacity={op}
                    pointerEvents={it.exiting ? "none" : undefined}
                    style={{
                      transform: pull ? `translate(${n(dx)}px, ${n(dy)}px)` : undefined,
                      cursor: props.onClick && idx !== undefined ? "pointer" : undefined,
                    }}
                    onPointerEnter={idx !== undefined ? (e) => c.setActive(idx, e.pointerType === "touch" ? "touch" : "pointer") : undefined}
                    onClick={idx !== undefined ? () => c.click(idx) : undefined}
                  />
                );
              })}

              {/* Keyboard focus arc ring */}
              {activeSlice && activeSlice.pi === pl.pi && c.via === "keyboard" ? (() => {
                const { x, y } = polar(activeSlice.cx, activeSlice.cy, activeSlice.explode, activeSlice.midDeg);
                const pull = slicePullPx(activeSlice, false, c.active ?? undefined);
                const rad = ((activeSlice.midDeg - 90) * Math.PI) / 180;
                const dx = Math.cos(rad) * pull;
                const dy = Math.sin(rad) * pull;
                return (
                  <path
                    className="kc-pie-slice"
                    d={annularArcPath(x, y, Math.max(0, activeSlice.rIn - 2), activeSlice.rOut + 3, activeSlice.startDeg, activeSlice.endDeg)}
                    fill="none"
                    stroke={layout.theme.ink}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    style={{ transform: pull ? `translate(${n(dx)}px, ${n(dy)}px)` : undefined, pointerEvents: "none" }}
                  />
                );
              })() : null}

              {pl.rimNodes.length > 0 ? (
                <g opacity={n(chromeFade)} style={{ pointerEvents: "none" }}>
                  <SvgAstList nodes={pl.rimNodes} />
                </g>
              ) : null}
            </g>

            {/* Slice labels (fade in progressively with sweep; inside labels move with pull-out) */}
            <g className="kc-pie-labels" style={{ pointerEvents: "none" }}>
              {pl.slices.map((s) => {
                if (s.labelNodes.length === 0) return null;
                const idx = sliceIndex.get(s.key);
                const fade = m.fade(pl.pi * 90 + D * 0.28 + (s.relStartDeg / 360) * D * 0.48, 240);
                if (fade <= 0.001) return null;
                const op = fade * sliceOpacity(s, false, idx);
                const pull = s.outside ? 0 : slicePullPx(s, false, idx);
                const rad = ((s.midDeg - 90) * Math.PI) / 180;
                const dx = Math.cos(rad) * pull;
                const dy = Math.sin(rad) * pull;
                return (
                  <g
                    key={`lbl-${s.key}`}
                    className="kc-pie-slice"
                    opacity={n(op)}
                    style={{ transform: pull ? `translate(${n(dx)}px, ${n(dy)}px)` : undefined }}
                  >
                    <SvgAstList nodes={s.labelNodes} />
                  </g>
                );
              })}

              {pl.chromeLabelNodes.length > 0 ? (
                <g opacity={n(chromeFade)}>
                  <SvgAstList nodes={pl.chromeLabelNodes} />
                </g>
              ) : null}
            </g>
          </g>
        );
      })}

      {layout.unitBoxNode ? <SvgAstList nodes={[layout.unitBoxNode]} /> : null}

      {layout.legend ? (
        <g className="kc-legend">
          {layout.legend.frameNode ? <SvgAstList nodes={[layout.legend.frameNode]} /> : null}
          {layout.legend.items.map((item) => {
            const canHighlight = c.interactiveLegend && item.index < layout.legendFills.length;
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
