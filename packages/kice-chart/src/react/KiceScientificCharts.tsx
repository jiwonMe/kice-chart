/**
 * Stage B animated & interactive scientific chart components:
 * - KiceWindBarbChart (풍향·풍속 관측 시계열)
 * - KiceSpectrumChart (스펙트럼선 위치)
 * - KiceNumberLineChart (단일 수치축·구간 표지)
 * - KiceTernaryChart (입체 좌표·세 지표 비교)
 * - KiceReactionPathChart (반응 경로·에너지 장벽)
 */

import { useId, useMemo, type ReactNode } from "react";
import { animatedDashArray } from "../charts/line/geometry";
import { renderKiceNumberLine } from "../charts/numberLine";
import { renderKiceReactionPath } from "../charts/reactionPath";
import { renderKiceSpectrum } from "../charts/spectrum";
import { renderKiceTernary } from "../charts/ternary";
import { renderKiceWindBarb } from "../charts/windBarb";
import { scaleLinear, scaleLog } from "../core/scale";
import { DefsRegistry, isSvgElement, n, type SvgChild, type SvgElement } from "../core/svg";
import { formatKiceNumber, stripMarkup } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type {
  KiceBaseSpec,
  KiceNumberLineSpec,
  KiceReactionPathSpec,
  KiceSpectrumSpec,
  KiceTernarySpec,
  KiceWindBarbSpec,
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

function compassLabel(deg: number): string {
  const dirs = ["북풍(N)", "북동풍(NE)", "동풍(E)", "남동풍(SE)", "남풍(S)", "남서풍(SW)", "서풍(W)", "북서풍(NW)"];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

function estimatePathLength(d: string): number {
  const nums = d.match(/-?d*.?d+/g)?.map(Number) ?? [];
  if (nums.length < 4) return 100;
  let len = 0;
  for (let i = 2; i < nums.length - 1; i += 2) {
    len += Math.hypot(nums[i] - nums[i - 2], nums[i + 1] - nums[i - 1]);
  }
  return Math.max(10, len);
}

// ---------------------------------------------------------------------------
// 1. KiceWindBarbChart (풍향·풍속 관측 시계열)
// ---------------------------------------------------------------------------
export interface KiceWindBarbChartProps extends KiceBaseReactProps {
  spec: KiceWindBarbSpec;
}

export function KiceWindBarbChart(props: KiceWindBarbChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;
  const dataKey = useMemo(() => JSON.stringify(spec.observations), [spec.observations]);
  const c = useKiceChart(props, { duration: 720, stagger: 90, dataKey });

  const { width, height, theme, defs, body } = useMemo(() => {
    const eff = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    const res = renderKiceWindBarb(eff, new DefsRegistry(prefix), false);
    const parts = splitSvgRoot(res.node);
    return { width: res.width, height: res.height, theme: resolveKiceTheme(eff.theme), ...parts };
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const marks = useMemo<Mark<number>[]>(
    () => spec.observations.map((obs, i) => ({ key: `wb-${i}-${obs.time}`, to: [1], from: [0], delay: i * (c.motion.stagger ?? 90), data: i })),
    [spec.observations, c.motion.stagger],
  );
  const m = useMotion(marks, c.motion);

  const unit = spec.speedUnit ?? "m/s";
  const events: KiceChartEvent[] = useMemo(
    () =>
      spec.observations.map((obs, i) => ({
        index: i,
        key: `wb-${i}`,
        category: obs.time,
        label: obs.time,
        value: obs.speed,
        formatted: `${compassLabel(obs.directionDeg)} ${formatKiceNumber(obs.speed)} ${unit}`,
      })),
    [spec.observations, unit],
  );

  // Extract card bounding boxes from kc-wind-card nodes
  const cardBoxes = useMemo(() => {
    const out: { x: number; y: number; w: number; h: number }[] = [];
    for (const ch of body) {
      if (isSvgElement(ch) && ch.attrs.class === "kc-wind-card") {
        const rect = ch.children.find((n0): n0 is SvgElement => isSvgElement(n0) && n0.tag === "rect");
        out.push({
          x: Number(rect?.attrs.x ?? 0),
          y: Number(rect?.attrs.y ?? 0),
          w: Number(rect?.attrs.width ?? 100),
          h: Number(rect?.attrs.height ?? 90),
        });
      }
    }
    return out;
  }, [body]);

  const activeObs = c.active !== null ? spec.observations[c.active] ?? null : null;
  let tip: KiceTooltipData | null = null;
  if (activeObs && c.active !== null) {
    const box = cardBoxes[c.active] ?? { x: width / 2, y: height / 2, w: 0, h: 0 };
    const cloudPct = Math.round((activeObs.cloudCover ?? 1) * 100);
    tip = {
      x: box.x + box.w / 2,
      y: box.y,
      title: activeObs.time,
      titleVoice: "gothic",
      rows: [
        { label: "풍향", labelVoice: "gothic", value: `${compassLabel(activeObs.directionDeg)} (${Math.round(activeObs.directionDeg)}°)`, strong: true },
        { label: "풍속", labelVoice: "gothic", value: `${formatKiceNumber(activeObs.speed)} ${unit}`, strong: true },
        { label: "운량", labelVoice: "gothic", value: `${cloudPct}%`, strong: false },
      ],
    };
  }

  let cardIdx = 0;
  return (
    <KiceChartFrame
      c={c}
      width={width}
      height={height}
      theme={theme}
      kind={spec.title ?? "풍향·풍속 관측"}
      ariaLabel={props.ariaLabel}
      description={props.description ?? `풍향·풍속 관측 카드 ${spec.observations.length}개.`}
      events={events}
      tip={tip}
      renderTip={props.tooltip}
      defs={defs}
      className={className}
      style={style}
    >
      {body.map((ch, idx) => {
        if (isSvgElement(ch) && ch.attrs.class === "kc-wind-card") {
          const i = cardIdx++;
          const obs = spec.observations[i];
          const s = Math.max(0, m.get(`wb-${i}-${obs?.time ?? ""}`)?.[0] ?? 1);
          const box = cardBoxes[i] ?? { x: 0, y: 0, w: 100, h: 90 };
          const cx = box.x + box.w / 2;
          const cy = box.y + box.h / 2;
          const isDirect = c.active === i;
          const op = c.active !== null && !isDirect ? 0.36 : 1;
          const scale = 0.88 + 0.12 * s;
          const tf = scale < 0.999 ? `translate(${n(cx)}, ${n(cy)}) scale(${n(scale)}) translate(${n(-cx)}, ${n(-cy)})` : undefined;
          return (
            <g
              key={idx}
              className="kc-mark"
              opacity={n(op * s)}
              transform={tf}
              onPointerEnter={(e) => c.setActive(i, e.pointerType === "touch" ? "touch" : "pointer")}
              onClick={() => c.click(i)}
              style={{ cursor: props.onClick ? "pointer" : "default" }}
            >
              {renderSvgChild(ch, "card")}
              {isDirect ? (
                <rect x={n(box.x - 1.5)} y={n(box.y - 1.5)} width={n(box.w + 3)} height={n(box.h + 3)} fill="none" stroke={theme.ink} strokeWidth={1.8} style={{ pointerEvents: "none" }} />
              ) : null}
            </g>
          );
        }
        return renderSvgChild(ch, idx);
      })}
    </KiceChartFrame>
  );
}

// ---------------------------------------------------------------------------
// 2. KiceSpectrumChart (스펙트럼선 위치)
// ---------------------------------------------------------------------------
export interface KiceSpectrumChartProps extends KiceBaseReactProps {
  spec: KiceSpectrumSpec;
}

export function KiceSpectrumChart(props: KiceSpectrumChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;
  const dataKey = useMemo(() => JSON.stringify({ d: spec.domain, s: spec.strips }), [spec.domain, spec.strips]);
  const c = useKiceChart(props, { duration: 760, stagger: 55, dataKey });

  const { width, height, theme, defs, body } = useMemo(() => {
    const eff = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    const res = renderKiceSpectrum(eff, new DefsRegistry(prefix), false);
    const parts = splitSvgRoot(res.node);
    return { width: res.width, height: res.height, theme: resolveKiceTheme(eff.theme), ...parts };
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  // Flatten all spectral lines with their actual SVG coordinates
  const linesMeta = useMemo(() => {
    const out: {
      key: string;
      si: number;
      li: number;
      stripLabel: string;
      kind: "emission" | "absorption";
      value: number;
      label: string;
      x: number;
      y: number;
      h: number;
    }[] = [];
    let stripIdx = 0;
    for (const ch of body) {
      if (isSvgElement(ch) && ch.attrs.class === "kc-spectrum-strip") {
        const stripSpec = spec.strips[stripIdx];
        const bgRect = ch.children.find((n0): n0 is SvgElement => isSvgElement(n0) && n0.tag === "rect");
        const x0 = Number(bgRect?.attrs.x ?? 0);
        const y0 = Number(bgRect?.attrs.y ?? 0);
        const w = Number(bgRect?.attrs.width ?? 200);
        const h = Number(bgRect?.attrs.height ?? 26);
        const sc = scaleLinear(spec.domain, [x0, x0 + w]);
        if (stripSpec) {
          stripSpec.lines.forEach((ln, li) => {
            out.push({
              key: `sp-${stripIdx}-${li}`,
              si: stripIdx,
              li,
              stripLabel: stripSpec.label ?? (stripSpec.kind === "emission" ? "방출 스펙트럼" : "흡수 스펙트럼"),
              kind: stripSpec.kind,
              value: ln.value,
              label: ln.badge ?? ln.label ?? `${formatKiceNumber(ln.value)}`,
              x: sc(ln.value),
              y: y0,
              h,
            });
          });
        }
        stripIdx++;
      }
    }
    return out;
  }, [body, spec]);

  const marks = useMemo<Mark<number>[]>(
    () => linesMeta.map((lm, i) => ({ key: lm.key, to: [1], from: [0], delay: i * (c.motion.stagger ?? 55), data: i })),
    [linesMeta, c.motion.stagger],
  );
  const m = useMotion(marks, c.motion);

  const unit = spec.axisLabel?.includes("nm") ? "nm" : "";
  const events: KiceChartEvent[] = useMemo(
    () =>
      linesMeta.map((lm, i) => ({
        index: i,
        key: lm.key,
        category: lm.stripLabel,
        label: stripMarkup(lm.label),
        series: lm.stripLabel,
        value: lm.value,
        formatted: `${formatKiceNumber(lm.value)}${unit ? ` ${unit}` : ""}`,
      })),
    [linesMeta, unit],
  );

  const activeLine = c.active !== null ? linesMeta[c.active] ?? null : null;
  let tip: KiceTooltipData | null = null;
  if (activeLine) {
    tip = {
      x: activeLine.x,
      y: activeLine.y,
      subtitle: activeLine.stripLabel,
      subtitleVoice: "gothic",
      title: activeLine.label,
      rows: [
        { label: "파장", labelVoice: "gothic", value: `${formatKiceNumber(activeLine.value)}${unit ? ` ${unit}` : ""}`, strong: true },
        { label: "종류", labelVoice: "gothic", value: activeLine.kind === "emission" ? "방출선" : "흡수선", strong: false },
      ],
    };
  }

  return (
    <KiceChartFrame
      c={c}
      width={width}
      height={height}
      theme={theme}
      kind={spec.title ?? "스펙트럼선"}
      ariaLabel={props.ariaLabel}
      description={props.description ?? `스펙트럼 띠 ${spec.strips.length}개, 선 ${linesMeta.length}개.`}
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
      {/* Interactive hit targets & highlight indicator for every spectral line */}
      {linesMeta.map((lm, i) => {
        const s = Math.max(0, m.get(lm.key)?.[0] ?? 1);
        const isDirect = c.active === i;
        return (
          <g
            key={lm.key}
            className="kc-mark"
            opacity={n(s)}
            onPointerEnter={(e) => c.setActive(i, e.pointerType === "touch" ? "touch" : "pointer")}
            onClick={() => c.click(i)}
            style={{ cursor: props.onClick ? "pointer" : "default" }}
          >
            <rect x={n(lm.x - 8)} y={n(lm.y - 4)} width={16} height={n(lm.h + 8)} fill="transparent" />
            {isDirect ? (
              <line
                x1={n(lm.x)}
                y1={n(lm.y - 5)}
                x2={n(lm.x)}
                y2={n(lm.y + lm.h + 5)}
                stroke={theme.ink}
                strokeWidth={2.2}
                strokeDasharray="2.5 2"
                style={{ pointerEvents: "none" }}
              />
            ) : null}
          </g>
        );
      })}
    </KiceChartFrame>
  );
}

// ---------------------------------------------------------------------------
// 3. KiceNumberLineChart (단일 수치축·구간 표지)
// ---------------------------------------------------------------------------
export interface KiceNumberLineChartProps extends KiceBaseReactProps {
  spec: KiceNumberLineSpec;
}

export function KiceNumberLineChart(props: KiceNumberLineChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;
  const dataKey = useMemo(() => JSON.stringify({ d: spec.domain, b: spec.bands }), [spec.domain, spec.bands]);
  const c = useKiceChart(props, { duration: 760, stagger: 60, dataKey });

  const { width, height, theme, defs, body } = useMemo(() => {
    const eff = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    const res = renderKiceNumberLine(eff, new DefsRegistry(prefix), false);
    const parts = splitSvgRoot(res.node);
    return { width: res.width, height: res.height, theme: resolveKiceTheme(eff.theme), ...parts };
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const bandBoxes = useMemo(() => {
    const pad = spec.padding ?? 8;
    const x0 = pad + 12;
    const x1 = width - pad - 12;
    const sc = spec.scale === "log" ? scaleLog(spec.domain, [x0, x1]) : scaleLinear(spec.domain, [x0, x1]);
    const axisGroup = body.find((ch): ch is SvgElement => isSvgElement(ch) && ch.attrs.class === "kc-number-line-axis");
    const axisLine = axisGroup?.children.find((ch): ch is SvgElement => isSvgElement(ch) && ch.tag === "line");
    const axisY = Number(axisLine?.attrs.y1 ?? height - 48);
    return spec.bands.map((b, i) => {
      const bx0 = sc(b.from);
      const bx1 = sc(b.to);
      const row = b.row ?? 0;
      const bandBottom = axisY - 14 - row * 34;
      const bandTop = bandBottom - 24;
      return {
        i,
        key: `nl-${i}`,
        band: b,
        x: Math.min(bx0, bx1),
        y: bandTop,
        w: Math.max(8, Math.abs(bx1 - bx0)),
        h: 24,
      };
    });
  }, [spec, width, height, body]);

  const marks = useMemo<Mark<number>[]>(
    () => bandBoxes.map((b) => ({ key: b.key, to: [1], from: [0], delay: b.i * (c.motion.stagger ?? 60), data: b.i })),
    [bandBoxes, c.motion.stagger],
  );
  const m = useMotion(marks, c.motion);

  const fmtVal = (v: number) => {
    if (spec.scale === "log" && v > 0) {
      const exp = Math.log10(v);
      if (Math.abs(exp - Math.round(exp)) < 1e-6) return `10^{${Math.round(exp)}}`;
    }
    return formatKiceNumber(v);
  };

  const events: KiceChartEvent[] = useMemo(
    () =>
      bandBoxes.map((b) => ({
        index: b.i,
        key: b.key,
        category: stripMarkup(b.band.label),
        label: stripMarkup(b.band.label),
        value: b.band.from,
        formatted: `${stripMarkup(fmtVal(b.band.from))} ~ ${stripMarkup(fmtVal(b.band.to))}`,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bandBoxes],
  );

  const activeBox = c.active !== null ? bandBoxes[c.active] ?? null : null;
  let tip: KiceTooltipData | null = null;
  if (activeBox) {
    tip = {
      x: activeBox.x + activeBox.w / 2,
      y: activeBox.y,
      title: activeBox.band.label,
      titleVoice: "gothic",
      rows: [
        { label: "구간", labelVoice: "gothic", value: `${fmtVal(activeBox.band.from)} ~ ${fmtVal(activeBox.band.to)}`, strong: true },
      ],
    };
  }

  return (
    <KiceChartFrame
      c={c}
      width={width}
      height={height}
      theme={theme}
      kind={spec.title ?? "단일 수치축·구간 표지"}
      ariaLabel={props.ariaLabel}
      description={props.description ?? `구간 ${spec.bands.length}개.`}
      events={events}
      tip={tip}
      renderTip={props.tooltip}
      defs={defs}
      className={className}
      style={style}
    >
      <g opacity={n(m.fade(0, 280))}>
        <SvgAstList nodes={body} />
      </g>
      {bandBoxes.map((b) => {
        const isDirect = c.active === b.i;
        return (
          <g
            key={b.key}
            className="kc-mark"
            onPointerEnter={(e) => c.setActive(b.i, e.pointerType === "touch" ? "touch" : "pointer")}
            onClick={() => c.click(b.i)}
            style={{ cursor: props.onClick ? "pointer" : "default" }}
          >
            <rect
              x={n(b.x)}
              y={n(b.y)}
              width={n(b.w)}
              height={n(b.h)}
              fill={isDirect ? "rgba(13,13,13,0.08)" : "transparent"}
              stroke={isDirect ? theme.ink : "none"}
              strokeWidth={1.4}
            />
          </g>
        );
      })}
    </KiceChartFrame>
  );
}

// ---------------------------------------------------------------------------
// 4. KiceTernaryChart (입체 좌표·세 지표 비교)
// ---------------------------------------------------------------------------
export interface KiceTernaryChartProps extends KiceBaseReactProps {
  spec: KiceTernarySpec;
}

export function KiceTernaryChart(props: KiceTernaryChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;
  const dataKey = useMemo(() => JSON.stringify({ m: spec.mode, a: spec.axes, p: spec.points }), [spec.mode, spec.axes, spec.points]);
  const c = useKiceChart(props, { duration: 780, stagger: 70, dataKey });

  const { width, height, theme, defs, body } = useMemo(() => {
    const eff = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    const res = renderKiceTernary(eff, new DefsRegistry(prefix), false);
    const parts = splitSvgRoot(res.node);
    return { width: res.width, height: res.height, theme: resolveKiceTheme(eff.theme), ...parts };
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  // Extract rendered sphere/point circles from kc-cube-points or kc-ternary-points
  const pointPositions = useMemo(() => {
    const grp = body.find((ch): ch is SvgElement => isSvgElement(ch) && (ch.attrs.class === "kc-cube-points" || ch.attrs.class === "kc-ternary-points"));
    const circles = (grp?.children ?? []).filter((ch): ch is SvgElement => isSvgElement(ch) && ch.tag === "circle");
    return spec.points.map((pt, i) => ({
      i,
      key: `ter-${i}`,
      pt,
      cx: Number(circles[i]?.attrs.cx ?? width / 2),
      cy: Number(circles[i]?.attrs.cy ?? height / 2),
      r: Number(circles[i]?.attrs.r ?? 5),
    }));
  }, [body, spec.points, width, height]);

  const marks = useMemo<Mark<number>[]>(
    () => pointPositions.map((p) => ({ key: p.key, to: [1], from: [0], delay: p.i * (c.motion.stagger ?? 70), data: p.i })),
    [pointPositions, c.motion.stagger],
  );
  const m = useMotion(marks, c.motion);

  const events: KiceChartEvent[] = useMemo(
    () =>
      spec.points.map((pt, i) => ({
        index: i,
        key: `ter-${i}`,
        category: stripMarkup(pt.label),
        label: stripMarkup(pt.label),
        value: pt.coords[0],
        formatted: spec.axes.map((ax, ai) => `${stripMarkup(ax)} ${formatKiceNumber(pt.coords[ai])}`).join(", "),
      })),
    [spec.points, spec.axes],
  );

  const activePt = c.active !== null ? pointPositions[c.active] ?? null : null;
  let tip: KiceTooltipData | null = null;
  if (activePt) {
    tip = {
      x: activePt.cx,
      y: activePt.cy - activePt.r - 2,
      title: activePt.pt.label,
      rows: spec.axes.map((ax, ai) => ({
        label: ax,
        labelVoice: "gothic",
        value: formatKiceNumber(activePt.pt.coords[ai]),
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
      kind={spec.title ?? "입체 좌표·세 지표 비교"}
      ariaLabel={props.ariaLabel}
      description={props.description ?? `세 지표 비교 (${spec.axes.join(", ")}), 점 ${spec.points.length}개.`}
      events={events}
      tip={tip}
      renderTip={props.tooltip}
      defs={defs}
      className={className}
      style={style}
    >
      {body.map((ch, idx) => {
        if (isSvgElement(ch) && (ch.attrs.class === "kc-cube-points" || ch.attrs.class === "kc-ternary-points")) {
          // Render points paired with their labels so each pops in & dims cleanly
          const kids = ch.children.filter(isSvgElement);
          const circles = kids.filter((k) => k.tag === "circle");
          const labels = kids.filter((k) => k.tag !== "circle");
          return (
            <g key={idx} className={String(ch.attrs.class)}>
              {pointPositions.map((p) => {
                const s = Math.max(0, m.get(p.key)?.[0] ?? 1);
                if (s <= 0.01) return null;
                const isDirect = c.active === p.i;
                const op = c.active !== null && !isDirect ? 0.32 : 1;
                const scale = s * (isDirect ? 1.28 : 1);
                const tf = `translate(${n(p.cx)}, ${n(p.cy)}) scale(${n(scale)}) translate(${n(-p.cx)}, ${n(-p.cy)})`;
                return (
                  <g
                    key={p.key}
                    className="kc-mark"
                    opacity={n(op)}
                    onPointerEnter={(e) => c.setActive(p.i, e.pointerType === "touch" ? "touch" : "pointer")}
                    onClick={() => c.click(p.i)}
                    style={{ cursor: props.onClick ? "pointer" : "default" }}
                  >
                    <circle cx={n(p.cx)} cy={n(p.cy)} r={12} fill="transparent" />
                    <g transform={tf}>{circles[p.i] ? renderSvgChild(circles[p.i], "c") : null}</g>
                    {labels[p.i] ? renderSvgChild(labels[p.i], "l") : null}
                    {isDirect ? <circle cx={n(p.cx)} cy={n(p.cy)} r={p.r * 1.45 + 3} fill="none" stroke={theme.ink} strokeWidth={1.5} style={{ pointerEvents: "none" }} /> : null}
                  </g>
                );
              })}
            </g>
          );
        }
        return renderSvgChild(ch, idx);
      })}
    </KiceChartFrame>
  );
}

// ---------------------------------------------------------------------------
// 5. KiceReactionPathChart (반응 경로·에너지 장벽)
// ---------------------------------------------------------------------------
export interface KiceReactionPathChartProps extends KiceBaseReactProps {
  spec: KiceReactionPathSpec;
}

export function KiceReactionPathChart(props: KiceReactionPathChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;
  const dataKey = useMemo(() => JSON.stringify({ c: spec.curves, d: spec.dimensions }), [spec.curves, spec.dimensions]);
  const c = useKiceChart(props, { duration: 920, stagger: 120, dataKey });

  const { width, height, theme, defs, body } = useMemo(() => {
    const eff = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    const res = renderKiceReactionPath(eff, new DefsRegistry(prefix), false);
    const parts = splitSvgRoot(res.node);
    return { width: res.width, height: res.height, theme: resolveKiceTheme(eff.theme), ...parts };
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const marks = useMemo<Mark<number>[]>(
    () => spec.curves.map((_, i) => ({ key: `rxn-${i}`, to: [1], from: [0], delay: i * (c.motion.stagger ?? 120), data: i })),
    [spec.curves, c.motion.stagger],
  );
  const m = useMotion(marks, c.motion);

  const events: KiceChartEvent[] = useMemo(
    () =>
      spec.curves.map((cv, i) => {
        const ea = cv.peakEnergy - cv.reactantEnergy;
        const dh = cv.productEnergy - cv.reactantEnergy;
        return {
          index: i,
          key: `rxn-${i}`,
          category: cv.label ?? `반응 경로 ${i + 1}`,
          label: stripMarkup(cv.label ?? `${spec.reactantLabel} → ${spec.productLabel}`),
          value: dh,
          formatted: `Ea ${formatKiceNumber(ea)} · ΔH ${formatKiceNumber(dh)}`,
        };
      }),
    [spec],
  );

  const activeCurve = c.active !== null ? spec.curves[c.active] ?? null : null;
  let tip: KiceTooltipData | null = null;
  if (activeCurve) {
    const ea = activeCurve.peakEnergy - activeCurve.reactantEnergy;
    const dh = activeCurve.productEnergy - activeCurve.reactantEnergy;
    const kindTxt = dh < 0 ? "발열 반응 (ΔH < 0)" : dh > 0 ? "흡열 반응 (ΔH > 0)" : "등엔탈피";
    tip = {
      x: width * 0.52,
      y: height * 0.25,
      subtitle: kindTxt,
      subtitleVoice: "gothic",
      title: activeCurve.label ?? `${spec.reactantLabel} → ${spec.productLabel}`,
      rows: [
        { label: "활성화 에너지 (E_a)", labelVoice: "gothic", value: formatKiceNumber(ea), strong: true },
        { label: "반응 엔탈피 (ΔH)", labelVoice: "gothic", value: `${dh > 0 ? "+" : ""}${formatKiceNumber(dh)}`, strong: true },
      ],
    };
  }

  return (
    <KiceChartFrame
      c={c}
      width={width}
      height={height}
      theme={theme}
      kind={spec.title ?? "반응 경로·에너지 장벽"}
      ariaLabel={props.ariaLabel}
      description={props.description ?? `반응 경로 ${spec.curves.length}개 (${spec.reactantLabel} → ${spec.productLabel}).`}
      events={events}
      tip={tip}
      renderTip={props.tooltip}
      defs={defs}
      className={className}
      style={style}
    >
      {body.map((ch, idx): ReactNode => {
        if (isSvgElement(ch) && ch.attrs.class === "kc-reaction-curves") {
          const kids = ch.children.filter(isSvgElement);
          let pathIdx = 0;
          return (
            <g key={idx} className="kc-reaction-curves">
              {kids.map((k, ki) => {
                if (k.tag === "path") {
                  const i = pathIdx++;
                  const d = String(k.attrs.d ?? "");
                  const len = estimatePathLength(d);
                  const prog = Math.max(0, Math.min(1, m.get(`rxn-${i}`)?.[0] ?? 1));
                  const baseDash = typeof k.attrs["stroke-dasharray"] === "string" ? k.attrs["stroke-dasharray"] : undefined;
                  const dash = prog >= 0.999 ? baseDash : animatedDashArray(baseDash, len * prog, len);
                  const isDirect = c.active === i;
                  const op = c.active !== null && !isDirect ? 0.3 : 1;
                  const sw = Number(k.attrs["stroke-width"] ?? theme.stroke.dataLine);
                  return (
                    <g
                      key={ki}
                      className="kc-mark"
                      opacity={n(op)}
                      onPointerEnter={(e) => c.setActive(i, e.pointerType === "touch" ? "touch" : "pointer")}
                      onClick={() => c.click(i)}
                      style={{ cursor: props.onClick ? "pointer" : "default" }}
                    >
                      <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                      <path
                        d={d}
                        fill="none"
                        stroke={String(k.attrs.stroke ?? theme.ink)}
                        strokeWidth={isDirect ? sw + 0.9 : sw}
                        strokeDasharray={dash}
                        strokeLinecap="round"
                      />
                    </g>
                  );
                }
                return <g key={ki} opacity={n(m.fade(240, 260))}>{renderSvgChild(k, ki)}</g>;
              })}
            </g>
          );
        }
        if (isSvgElement(ch) && ch.attrs.class === "kc-reaction-dimensions") {
          return <g key={idx} opacity={n(m.fade(300, 260))}>{renderSvgChild(ch, idx)}</g>;
        }
        return renderSvgChild(ch, idx);
      })}
    </KiceChartFrame>
  );
}
