/**
 * Stage C animated & interactive diagram components (completing 22/22 KICE chart types):
 * - KiceEnergyBandChart (에너지띠·띠 간격)
 * - KiceAreaChart (누적 면적 그래프)
 * - KicePolarityStripChart (연령축 줄무늬 구간)
 * - KiceTreemapChart (비례 면적 분할도)
 * - KiceElevationZoneChart (단면 위 고도별 분포대)
 */

import { useId, useMemo, type ReactNode } from "react";
import { renderKiceArea } from "../charts/area";
import { renderKiceElevationZone } from "../charts/elevationZone";
import { renderKiceEnergyBand } from "../charts/energyBand";
import { animatedDashArray } from "../charts/line/geometry";
import { renderKicePolarityStrip } from "../charts/polarityStrip";
import { renderKiceTreemap } from "../charts/treemap";
import { crisp, DefsRegistry, isSvgElement, n, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, stripMarkup } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type {
  KiceAreaSpec,
  KiceBaseSpec,
  KiceElevationZoneSpec,
  KiceEnergyBandSpec,
  KicePolarityStripSpec,
  KiceTreemapSpec,
} from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { renderSvgChild, SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

function mergeHooks<T extends KiceBaseSpec>(spec: T, props: KiceBaseReactProps): T {
  if (!props.mathRenderer && !props.axisTitleRenderer) return spec;
  const merged: Partial<KiceTheme> = {
    ...resolveKiceTheme(spec.theme),
    ...(props.mathRenderer ? { mathRenderer: props.mathRenderer } : {}),
    ...(props.axisTitleRenderer ? { axisTitleRenderer: props.axisTitleRenderer } : {}),
  };
  return { ...spec, theme: merged };
}

function splitSvgRoot(doc: SvgElement): { defs: SvgElement[]; body: SvgChild[] } {
  const defs: SvgElement[] = [];
  const body: SvgChild[] = [];
  for (const ch of doc.children) {
    if (isSvgElement(ch) && ch.tag === "defs") {
      for (const d of ch.children) if (isSvgElement(d)) defs.push(d);
    } else {
      body.push(ch);
    }
  }
  return { defs, body };
}

function estimatePathLen(d: string): number {
  const nums = d.match(/-?d*.?d+/g)?.map(Number) ?? [];
  if (nums.length < 4) return 100;
  let len = 0;
  for (let i = 2; i < nums.length - 1; i += 2) len += Math.hypot(nums[i] - nums[i - 2], nums[i + 1] - nums[i - 1]);
  return Math.max(10, len);
}

// ---------------------------------------------------------------------------
// 1. KiceEnergyBandChart (에너지띠·띠 간격)
// ---------------------------------------------------------------------------
export interface KiceEnergyBandChartProps extends KiceBaseReactProps {
  spec: KiceEnergyBandSpec;
}

export function KiceEnergyBandChart(props: KiceEnergyBandChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;
  const dataKey = useMemo(() => JSON.stringify(spec.columns), [spec.columns]);
  const c = useKiceChart(props, { duration: 760, stagger: 100, dataKey });

  const { width, height, theme, defs, body } = useMemo(() => {
    const eff = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    const res = renderKiceEnergyBand(eff, new DefsRegistry(prefix), false);
    const parts = splitSvgRoot(res.node);
    return { width: res.width, height: res.height, theme: resolveKiceTheme(eff.theme), ...parts };
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const colBoxes = useMemo(() => {
    const out: { x: number; y: number; w: number; h: number }[] = [];
    for (const ch of body) {
      if (isSvgElement(ch) && ch.attrs.class === "kc-band-column") {
        const rects = ch.children.filter((k): k is SvgElement => isSvgElement(k) && k.tag === "rect");
        const xs = rects.map((r) => Number(r.attrs.x ?? 0));
        const ys = rects.map((r) => Number(r.attrs.y ?? 0));
        const bots = rects.map((r) => Number(r.attrs.y ?? 0) + Number(r.attrs.height ?? 0));
        const w = Number(rects[0]?.attrs.width ?? 80);
        out.push({ x: Math.min(...xs), y: Math.min(...ys), w, h: Math.max(...bots) - Math.min(...ys) });
      }
    }
    return out;
  }, [body]);

  const marks = useMemo<Mark<number>[]>(
    () => spec.columns.map((_, i) => ({ key: `eb-${i}`, to: [1], from: [0], delay: i * (c.motion.stagger ?? 100), data: i })),
    [spec.columns, c.motion.stagger],
  );
  const m = useMotion(marks, c.motion);

  const events: KiceChartEvent[] = useMemo(
    () =>
      spec.columns.map((col, i) => {
        const gap = col.conduction[0] - col.valence[1];
        return {
          index: i,
          key: `eb-${i}`,
          category: stripMarkup(col.label),
          label: stripMarkup(col.label),
          value: gap,
          formatted: `띠 간격 ${formatKiceNumber(gap)}`,
        };
      }),
    [spec.columns],
  );

  const activeCol = c.active !== null ? spec.columns[c.active] ?? null : null;
  let tip: KiceTooltipData | null = null;
  if (activeCol && c.active !== null) {
    const box = colBoxes[c.active] ?? { x: width / 2, y: height / 3, w: 0, h: 0 };
    const gap = activeCol.conduction[0] - activeCol.valence[1];
    tip = {
      x: box.x + box.w / 2,
      y: box.y,
      title: activeCol.label,
      rows: [
        { label: "띠 간격 (E_g)", labelVoice: "gothic", value: formatKiceNumber(gap), strong: true },
        { label: "전도띠", labelVoice: "gothic", value: `${formatKiceNumber(activeCol.conduction[0])} ~ ${formatKiceNumber(activeCol.conduction[1])}`, strong: false },
        { label: "원자가 띠", labelVoice: "gothic", value: `${formatKiceNumber(activeCol.valence[0])} ~ ${formatKiceNumber(activeCol.valence[1])}`, strong: false },
      ],
    };
  }

  let colIdx = 0;
  return (
    <KiceChartFrame
      c={c}
      width={width}
      height={height}
      theme={theme}
      kind={spec.title ?? "에너지띠·띠 간격"}
      ariaLabel={props.ariaLabel}
      description={props.description ?? `에너지띠 구조 ${spec.columns.length}종.`}
      events={events}
      tip={tip}
      renderTip={props.tooltip}
      defs={defs}
      className={className}
      style={style}
    >
      {body.map((ch, idx) => {
        if (isSvgElement(ch) && ch.attrs.class === "kc-band-column") {
          const i = colIdx++;
          const s = Math.max(0, m.get(`eb-${i}`)?.[0] ?? 1);
          const isDirect = c.active === i;
          const op = c.active !== null && !isDirect ? 0.34 : 1;
          const box = colBoxes[i] ?? { x: 0, y: 0, w: 80, h: 120 };
          return (
            <g
              key={idx}
              className="kc-mark"
              opacity={n(op * s)}
              onPointerEnter={(e) => c.setActive(i, e.pointerType === "touch" ? "touch" : "pointer")}
              onClick={() => c.click(i)}
              style={{ cursor: props.onClick ? "pointer" : "default" }}
            >
              <rect x={n(box.x - 4)} y={n(box.y - 4)} width={n(box.w + 8)} height={n(box.h + 8)} fill="transparent" />
              {renderSvgChild(ch, "col")}
            </g>
          );
        }
        return renderSvgChild(ch, idx);
      })}
    </KiceChartFrame>
  );
}

// ---------------------------------------------------------------------------
// 2. KiceAreaChart (누적 면적 그래프)
// ---------------------------------------------------------------------------
export interface KiceAreaChartProps extends KiceBaseReactProps {
  spec: KiceAreaSpec;
}

export function KiceAreaChart(props: KiceAreaChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;
  const dataKey = useMemo(() => JSON.stringify(spec.series), [spec.series]);
  const c = useKiceChart(props, { duration: 920, stagger: 100, dataKey });

  const { width, height, theme, defs, body } = useMemo(() => {
    const eff = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    const res = renderKiceArea(eff, new DefsRegistry(prefix), false);
    const parts = splitSvgRoot(res.node);
    return { width: res.width, height: res.height, theme: resolveKiceTheme(eff.theme), ...parts };
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const marks = useMemo<Mark<number>[]>(
    () => spec.series.map((_, i) => ({ key: `ar-${i}`, to: [1], from: [0], delay: i * (c.motion.stagger ?? 100), data: i })),
    [spec.series, c.motion.stagger],
  );
  const m = useMotion(marks, c.motion);

  const normalized = useMemo(
    () => spec.series.map((s) => ({ ...s, pts: s.points.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : p)) })),
    [spec.series],
  );
  const xs = useMemo(() => normalized[0]?.pts.map((p) => p.x) ?? [], [normalized]);

  const events: KiceChartEvent[] = useMemo(
    () =>
      xs.map((xv, i) => ({
        index: i,
        key: `ax-${i}`,
        category: formatKiceNumber(xv),
        label: formatKiceNumber(xv),
        value: normalized[0]?.pts[i]?.y ?? null,
        formatted: normalized.map((s) => `${stripMarkup(s.label)} ${formatKiceNumber(s.pts[i]?.y ?? 0)}`).join(", "),
      })),
    [xs, normalized],
  );

  // Locate plot rect from border rect/path
  const plotBox = useMemo(() => {
    const border = body.find((ch): ch is SvgElement => isSvgElement(ch) && ch.tag === "rect" && ch.attrs.fill === "none");
    return {
      x: Number(border?.attrs.x ?? 40),
      y: Number(border?.attrs.y ?? 16),
      w: Number(border?.attrs.width ?? width - 60),
      h: Number(border?.attrs.height ?? height - 60),
    };
  }, [body, width, height]);

  const activeX = c.active !== null ? xs[c.active] : undefined;
  const xMin = xs[0] ?? 0;
  const xMax = xs[xs.length - 1] ?? 1;
  const activePx = activeX !== undefined ? plotBox.x + ((activeX - xMin) / Math.max(1e-6, xMax - xMin)) * plotBox.w : null;

  let tip: KiceTooltipData | null = null;
  if (activeX !== undefined && activePx !== null && c.active !== null) {
    tip = {
      x: activePx,
      y: plotBox.y + 20,
      title: formatKiceNumber(activeX),
      rows: normalized.map((s) => ({
        label: s.label,
        labelVoice: "gothic",
        value: `${formatKiceNumber(s.pts[c.active!]?.y ?? 0)}${spec.percent ? "%" : ""}`,
        strong: true,
      })),
    };
  }

  return (
    <KiceChartFrame
      c={c}
      width={width}
      height={height}
      theme={theme}
      kind={spec.title ?? "누적 면적 그래프"}
      ariaLabel={props.ariaLabel}
      description={props.description ?? `면적 그래프 ${spec.series.length}개 계열.`}
      events={events}
      tip={tip}
      renderTip={props.tooltip}
      defs={defs}
      className={className}
      style={style}
    >
      {body.map((ch, idx): ReactNode => {
        if (isSvgElement(ch) && ch.attrs.class === "kc-areas") {
          const kids = ch.children.filter(isSvgElement);
          let strokeIdx = 0;
          return (
            <g key={idx} className="kc-areas">
              {kids.map((k, ki) => {
                if (k.tag === "path" && k.attrs.fill === "none") {
                  const i = strokeIdx++;
                  const d = String(k.attrs.d ?? "");
                  const len = estimatePathLen(d);
                  const prog = Math.max(0, Math.min(1, m.get(`ar-${i}`)?.[0] ?? 1));
                  const baseDash = typeof k.attrs["stroke-dasharray"] === "string" ? k.attrs["stroke-dasharray"] : undefined;
                  const dash = prog >= 0.999 ? baseDash : animatedDashArray(baseDash, len * prog, len);
                  return (
                    <path
                      key={ki}
                      d={d}
                      fill="none"
                      stroke={String(k.attrs.stroke ?? theme.ink)}
                      strokeWidth={Number(k.attrs["stroke-width"] ?? theme.stroke.dataLine)}
                      strokeDasharray={dash}
                    />
                  );
                }
                return <g key={ki} opacity={n(m.fade(140, 340))}>{renderSvgChild(k, ki)}</g>;
              })}
            </g>
          );
        }
        return renderSvgChild(ch, idx);
      })}
      {activePx !== null ? (
        <line
          className="kc-guide"
          x1={0}
          y1={crisp(plotBox.y)}
          x2={0}
          y2={crisp(plotBox.y + plotBox.h)}
          stroke={theme.inkMuted}
          strokeWidth={0.85}
          strokeDasharray="3 2.5"
          style={{ transform: `translateX(${crisp(activePx)}px)`, pointerEvents: "none" }}
        />
      ) : null}
      {xs.map((xv, i) => {
        const px = plotBox.x + ((xv - xMin) / Math.max(1e-6, xMax - xMin)) * plotBox.w;
        const step = plotBox.w / Math.max(1, xs.length);
        return (
          <rect
            key={i}
            x={n(px - step / 2)}
            y={n(plotBox.y)}
            width={n(Math.max(8, step))}
            height={n(plotBox.h)}
            fill="transparent"
            onPointerEnter={(e) => c.setActive(i, e.pointerType === "touch" ? "touch" : "pointer")}
            onClick={() => c.click(i)}
            style={{ cursor: props.onClick ? "pointer" : "default" }}
          />
        );
      })}
    </KiceChartFrame>
  );
}

// ---------------------------------------------------------------------------
// 3. KicePolarityStripChart (연령축 줄무늬 구간)
// ---------------------------------------------------------------------------
export interface KicePolarityStripChartProps extends KiceBaseReactProps {
  spec: KicePolarityStripSpec;
}

export function KicePolarityStripChart(props: KicePolarityStripChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;
  const dataKey = useMemo(() => JSON.stringify({ s: spec.series, p: spec.polarity }), [spec.series, spec.polarity]);
  const c = useKiceChart(props, { duration: 860, stagger: 50, dataKey });

  const { width, height, theme, defs, body } = useMemo(() => {
    const eff = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    const res = renderKicePolarityStrip(eff, new DefsRegistry(prefix), false);
    const parts = splitSvgRoot(res.node);
    return { width: res.width, height: res.height, theme: resolveKiceTheme(eff.theme), ...parts };
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const marks = useMemo<Mark<number>[]>(
    () => [
      ...spec.series.map((_, i) => ({ key: `pc-${i}`, to: [1], from: [0], delay: i * 100, data: i })),
      ...spec.polarity.map((_, i) => ({ key: `pp-${i}`, to: [1], from: [0], delay: i * 40, data: i })),
    ],
    [spec.series, spec.polarity],
  );
  const m = useMotion(marks, c.motion);

  const stripeRects = useMemo(() => {
    const grp = body.find((ch): ch is SvgElement => isSvgElement(ch) && ch.attrs.class === "kc-polarity-strip");
    const rects = (grp?.children ?? []).filter((ch): ch is SvgElement => isSvgElement(ch) && ch.tag === "rect" && ch.attrs.fill !== "none");
    return spec.polarity.map((iv, i) => ({
      i,
      iv,
      x: Number(rects[i]?.attrs.x ?? width - 40),
      y: Number(rects[i]?.attrs.y ?? 20),
      w: Number(rects[i]?.attrs.width ?? 14),
      h: Number(rects[i]?.attrs.height ?? 14),
    }));
  }, [body, spec.polarity, width]);

  const events: KiceChartEvent[] = useMemo(
    () =>
      spec.polarity.map((iv, i) => ({
        index: i,
        key: `pp-${i}`,
        category: iv.normal ? "정자극기" : "역자극기",
        label: `${formatKiceNumber(iv.from)}~ ${formatKiceNumber(iv.to)}`,
        value: iv.to - iv.from,
        formatted: iv.normal ? "정자극기" : "역자극기",
      })),
    [spec.polarity],
  );

  const activeStripe = c.active !== null ? stripeRects[c.active] ?? null : null;
  let tip: KiceTooltipData | null = null;
  if (activeStripe) {
    tip = {
      x: activeStripe.x,
      y: activeStripe.y + activeStripe.h / 2,
      title: activeStripe.iv.normal ? "정자극기" : "역자극기",
      titleVoice: "gothic",
      rows: [
        {
          label: "연령 구간",
          labelVoice: "gothic",
          value: `${formatKiceNumber(activeStripe.iv.from)} ~ ${formatKiceNumber(activeStripe.iv.to)} 백만 년`,
          fill: activeStripe.iv.normal ? theme.ink : theme.paper,
          strong: true,
        },
      ],
    };
  }

  return (
    <KiceChartFrame
      c={c}
      width={width}
      height={height}
      theme={theme}
      kind={spec.title ?? "연령축 줄무늬 구간"}
      ariaLabel={props.ariaLabel}
      description={props.description ?? `고지자기 극성 구간 ${spec.polarity.length}개.`}
      events={events}
      tip={tip}
      renderTip={props.tooltip}
      defs={defs}
      className={className}
      style={style}
    >
      {body.map((ch, idx): ReactNode => {
        if (isSvgElement(ch) && ch.attrs.class === "kc-polarity-curves") {
          const kids = ch.children.filter(isSvgElement);
          let pIdx = 0;
          return (
            <g key={idx} className="kc-polarity-curves">
              {kids.map((k, ki) => {
                if (k.tag === "path") {
                  const i = pIdx++;
                  const d = String(k.attrs.d ?? "");
                  const len = estimatePathLen(d);
                  const prog = Math.max(0, Math.min(1, m.get(`pc-${i}`)?.[0] ?? 1));
                  const baseDash = typeof k.attrs["stroke-dasharray"] === "string" ? k.attrs["stroke-dasharray"] : undefined;
                  const dash = prog >= 0.999 ? baseDash : animatedDashArray(baseDash, len * prog, len);
                  return <path key={ki} d={d} fill="none" stroke={theme.ink} strokeWidth={Number(k.attrs["stroke-width"] ?? theme.stroke.dataLine)} strokeDasharray={dash} />;
                }
                return <g key={ki} opacity={n(m.fade(220, 260))}>{renderSvgChild(k, ki)}</g>;
              })}
            </g>
          );
        }
        return renderSvgChild(ch, idx);
      })}
      {stripeRects.map((sr) => {
        const isDirect = c.active === sr.i;
        return (
          <rect
            key={sr.i}
            x={n(sr.x - 2)}
            y={n(sr.y)}
            width={n(sr.w + 4)}
            height={n(Math.max(4, sr.h))}
            fill="transparent"
            stroke={isDirect ? theme.ink : "none"}
            strokeWidth={1.6}
            onPointerEnter={(e) => c.setActive(sr.i, e.pointerType === "touch" ? "touch" : "pointer")}
            onClick={() => c.click(sr.i)}
            style={{ cursor: props.onClick ? "pointer" : "default" }}
          />
        );
      })}
    </KiceChartFrame>
  );
}

// ---------------------------------------------------------------------------
// 4. KiceTreemapChart (비례 면적 분할도)
// ---------------------------------------------------------------------------
export interface KiceTreemapChartProps extends KiceBaseReactProps {
  spec: KiceTreemapSpec;
}

export function KiceTreemapChart(props: KiceTreemapChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;
  const dataKey = useMemo(() => JSON.stringify({ i: spec.items, p: spec.panels }), [spec.items, spec.panels]);
  const c = useKiceChart(props, { duration: 760, stagger: 35, dataKey });

  const { width, height, theme, defs, body } = useMemo(() => {
    const eff = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    const res = renderKiceTreemap(eff, new DefsRegistry(prefix), false);
    const parts = splitSvgRoot(res.node);
    return { width: res.width, height: res.height, theme: resolveKiceTheme(eff.theme), ...parts };
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const panels = useMemo(() => (spec.panels && spec.panels.length > 0 ? spec.panels : [{ items: spec.items ?? [] }]), [spec.panels, spec.items]);

  // Extract tile rect geometry directly from emitted kc-treemap-panel AST
  const tiles = useMemo(() => {
    const out: {
      index: number;
      key: string;
      pi: number;
      panelTitle: string;
      label: string;
      value: number;
      pct: number;
      fill: string;
      x: number;
      y: number;
      w: number;
      h: number;
    }[] = [];
    let pIdx = 0;
    for (const ch of body) {
      if (isSvgElement(ch) && ch.attrs.class === "kc-treemap-panel") {
        const panel = panels[pIdx];
        if (!panel) continue;
        const validItems = panel.items.filter((it) => it.value > 0);
        const total = validItems.reduce((a, b) => a + b.value, 0) || 1;
        const rects = ch.children.filter((k): k is SvgElement => isSvgElement(k) && k.tag === "rect" && k.attrs.fill !== "none");
        validItems.forEach((it, ri) => {
          const r = rects[ri];
          if (!r) return;
          out.push({
            index: out.length,
            key: `tm-${pIdx}-${ri}`,
            pi: pIdx,
            panelTitle: panel.title ?? "",
            label: stripMarkup(it.label.replace(/\n/g, " ")),
            value: it.value,
            pct: (it.value / total) * 100,
            fill: String(r.attrs.fill ?? theme.fills.light),
            x: Number(r.attrs.x ?? 0),
            y: Number(r.attrs.y ?? 0),
            w: Number(r.attrs.width ?? 0),
            h: Number(r.attrs.height ?? 0),
          });
        });
        pIdx++;
      }
    }
    return out;
  }, [body, panels, theme.fills.light]);

  const marks = useMemo<Mark<number>[]>(
    () => tiles.map((t) => ({ key: t.key, to: [1], from: [0], delay: t.index * Math.min(35, 360 / Math.max(1, tiles.length)), data: t.index })),
    [tiles],
  );
  const m = useMotion(marks, c.motion);

  const events: KiceChartEvent[] = useMemo(
    () =>
      tiles.map((t) => ({
        index: t.index,
        key: t.key,
        category: t.panelTitle || t.label,
        label: t.panelTitle ? `${t.panelTitle} · ${t.label}` : t.label,
        value: t.value,
        displayValue: t.pct,
        formatted: `${formatKiceNumber(t.pct, 1)}% (${formatKiceNumber(t.value)})`,
      })),
    [tiles],
  );

  const activeTile = c.active !== null ? tiles[c.active] ?? null : null;
  let tip: KiceTooltipData | null = null;
  if (activeTile) {
    tip = {
      x: activeTile.x + activeTile.w / 2,
      y: activeTile.y,
      subtitle: activeTile.panelTitle || undefined,
      title: activeTile.label,
      titleVoice: "gothic",
      rows: [
        { label: "비중", labelVoice: "gothic", value: `${formatKiceNumber(activeTile.pct, 1)}%`, fill: activeTile.fill, strong: true },
        { label: "값", labelVoice: "gothic", value: formatKiceNumber(activeTile.value), strong: false },
      ],
    };
  }

  return (
    <KiceChartFrame
      c={c}
      width={width}
      height={height}
      theme={theme}
      kind={spec.title ?? "비례 면적 분할도"}
      ariaLabel={props.ariaLabel}
      description={props.description ?? `비례 면적 분할도 ${panels.length}개 패널, ${tiles.length}개 항목.`}
      events={events}
      tip={tip}
      renderTip={props.tooltip}
      defs={defs}
      className={className}
      style={style}
    >
      <g opacity={n(m.fade(0, 260))}>
        <SvgAstList nodes={body} />
      </g>
      {tiles.map((t) => {
        const isDirect = c.active === t.index;
        const isSameName = activeTile !== null && t.label === activeTile.label;
        const dim = activeTile !== null && !isSameName;
        return (
          <rect
            key={t.key}
            className="kc-mark"
            x={n(t.x)}
            y={n(t.y)}
            width={n(Math.max(1, t.w))}
            height={n(Math.max(1, t.h))}
            fill={dim ? "rgba(255,255,255,0.58)" : isDirect ? "rgba(13,13,13,0.08)" : "transparent"}
            stroke={isDirect ? theme.ink : "none"}
            strokeWidth={isDirect ? 1.8 : 0}
            onPointerEnter={(e) => c.setActive(t.index, e.pointerType === "touch" ? "touch" : "pointer")}
            onClick={() => c.click(t.index)}
            style={{ cursor: props.onClick ? "pointer" : "default" }}
          />
        );
      })}
    </KiceChartFrame>
  );
}

// ---------------------------------------------------------------------------
// 5. KiceElevationZoneChart (단면 위 고도별 분포대)
// ---------------------------------------------------------------------------
export interface KiceElevationZoneChartProps extends KiceBaseReactProps {
  spec: KiceElevationZoneSpec;
}

export function KiceElevationZoneChart(props: KiceElevationZoneChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;
  const dataKey = useMemo(() => JSON.stringify(spec.zones), [spec.zones]);
  const c = useKiceChart(props, { duration: 820, stagger: 90, dataKey });

  const { width, height, theme, defs, body } = useMemo(() => {
    const eff = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    const res = renderKiceElevationZone(eff, new DefsRegistry(prefix), false);
    const parts = splitSvgRoot(res.node);
    return { width: res.width, height: res.height, theme: resolveKiceTheme(eff.theme), ...parts };
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const marks = useMemo<Mark<number>[]>(
    () => spec.zones.map((_, i) => ({ key: `ez-${i}`, to: [1], from: [0], delay: i * (c.motion.stagger ?? 90), data: i })),
    [spec.zones, c.motion.stagger],
  );
  const m = useMotion(marks, c.motion);

  const leftEnd = spec.leftEndLabel ?? "북";
  const rightEnd = spec.rightEndLabel ?? "남";
  const events: KiceChartEvent[] = useMemo(
    () =>
      spec.zones.map((z, i) => ({
        index: i,
        key: `ez-${i}`,
        category: stripMarkup(z.label),
        label: stripMarkup(z.label),
        value: (z.leftTop + z.rightTop) / 2,
        formatted: `${leftEnd} ~${formatKiceNumber(z.leftTop)} · ${rightEnd} ~${formatKiceNumber(z.rightTop)}`,
      })),
    [spec.zones, leftEnd, rightEnd],
  );

  // Extract mountain clipId and band vertical bounds for interactive hover
  const clipId = useMemo(() => {
    const bandG = body.find((ch): ch is SvgElement => isSvgElement(ch) && ch.attrs.class === "kc-elevation-bands");
    const attr = String(bandG?.attrs["clip-path"] ?? "");
    const mm = /url\(#([^)]+)\)/.exec(attr);
    return mm ? mm[1] : null;
  }, [body]);

  const zonePolys = useMemo(() => {
    const bandG = body.find((ch): ch is SvgElement => isSvgElement(ch) && ch.attrs.class === "kc-elevation-bands");
    const lines = (bandG?.children ?? []).filter((ch): ch is SvgElement => isSvgElement(ch) && ch.tag === "line");
    const plotX = Number(lines[0]?.attrs.x1 ?? 40);
    const plotX2 = Number(lines[0]?.attrs.x2 ?? width - 60);
    const topY = 26;
    const botY = height - 32;
    const yAt = (alt: number) => botY - ((botY - topY) * alt) / 100;
    let prevL = 0;
    let prevR = 0;
    return spec.zones.map((z, i) => {
      const yL0 = yAt(prevL);
      const yR0 = yAt(prevR);
      const yL1 = yAt(z.leftTop);
      const yR1 = yAt(z.rightTop);
      prevL = z.leftTop;
      prevR = z.rightTop;
      return {
        i,
        z,
        points: `${n(plotX)},${n(yL0)} ${n(plotX2)},${n(yR0)} ${n(plotX2)},${n(yR1)} ${n(plotX)},${n(yL1)}`,
        midX: (plotX + plotX2) / 2,
        midY: (yL0 + yR0 + yL1 + yR1) / 4,
      };
    });
  }, [body, spec.zones, width, height]);

  const activeZone = c.active !== null ? zonePolys[c.active] ?? null : null;
  let tip: KiceTooltipData | null = null;
  if (activeZone) {
    tip = {
      x: activeZone.midX,
      y: activeZone.midY,
      title: activeZone.z.label,
      titleVoice: "gothic",
      rows: [
        { label: `${leftEnd}사면 상한`, labelVoice: "gothic", value: formatKiceNumber(activeZone.z.leftTop), strong: true },
        { label: `${rightEnd}사면 상한`, labelVoice: "gothic", value: formatKiceNumber(activeZone.z.rightTop), strong: true },
      ],
    };
  }

  return (
    <KiceChartFrame
      c={c}
      width={width}
      height={height}
      theme={theme}
      kind={spec.title ?? "고도별 분포대"}
      ariaLabel={props.ariaLabel}
      description={props.description ?? `고도별 분포대 ${spec.zones.length}개 구간.`}
      events={events}
      tip={tip}
      renderTip={props.tooltip}
      defs={defs}
      className={className}
      style={style}
    >
      <g opacity={n(m.fade(0, 300))}>
        <SvgAstList nodes={body} />
      </g>
      <g clipPath={clipId ? `url(#${clipId})` : undefined}>
        {zonePolys.map((zp) => {
          const isDirect = c.active === zp.i;
          return (
            <polygon
              key={zp.i}
              className="kc-mark"
              points={zp.points}
              fill={isDirect ? "rgba(13,13,13,0.14)" : "transparent"}
              onPointerEnter={(e) => c.setActive(zp.i, e.pointerType === "touch" ? "touch" : "pointer")}
              onClick={() => c.click(zp.i)}
              style={{ cursor: props.onClick ? "pointer" : "default" }}
            />
          );
        })}
      </g>
    </KiceChartFrame>
  );
}
