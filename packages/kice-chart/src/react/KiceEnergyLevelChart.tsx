import { useId, useMemo } from "react";
import { animatedDashArray } from "../charts/line/geometry";
import { computeKiceEnergyLevelLayout, type KiceEnergyLevelRowLayout, type KiceEnergyTransitionLayout } from "../charts/energyLevel";
import { crisp, DefsRegistry, n } from "../core/svg";
import { formatKiceNumber } from "../core/text";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceEnergyLevelSpec } from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { renderSvgChild, SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

export interface KiceEnergyLevelChartProps extends KiceBaseReactProps {
  spec: KiceEnergyLevelSpec;
}

type EnergyMarkPayload =
  | { kind: "level"; level: KiceEnergyLevelRowLayout }
  | { kind: "transition"; transition: KiceEnergyTransitionLayout };

export function KiceEnergyLevelChart(props: KiceEnergyLevelChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const dataKey = useMemo(() => JSON.stringify({ l: spec.levels, t: spec.transitions, s: spec.spacing }), [spec]);
  const c = useKiceChart(props, { duration: 860, stagger: 75, dataKey });

  const layout = useMemo(() => {
    const effective: KiceEnergyLevelSpec =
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
    return computeKiceEnergyLevelLayout(effective, new DefsRegistry(prefix), false);
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const stg = c.motion.stagger ?? 75;
  const marks = useMemo<Mark<EnergyMarkPayload>[]>(() => {
    const out: Mark<EnergyMarkPayload>[] = layout.levels.map((lv, i) => ({
      key: `lv-${lv.id}`,
      to: [1],
      from: [0],
      enter: [0],
      exit: [0],
      delay: i * stg,
      data: { kind: "level", level: lv },
    }));
    const transBaseDelay = Math.min(260, layout.levels.length * stg);
    layout.transitions.forEach((tr, i) => {
      out.push({
        key: tr.key,
        to: [1],
        from: [0],
        enter: [0],
        exit: [0],
        delay: transBaseDelay + i * (stg + 25),
        data: { kind: "transition", transition: tr },
      });
    });
    return out;
  }, [layout, stg]);

  const m = useMotion(marks, c.motion);

  // Interactive events: transitions first (primary study focus), then energy levels
  const nTrans = layout.transitions.length;
  const events: KiceChartEvent[] = useMemo(() => {
    const out: KiceChartEvent[] = layout.transitions.map((tr, i) => {
      const deltaStr = formatKiceNumber(Math.round(tr.deltaEnergy * 1000) / 1000);
      return {
        index: i,
        key: tr.key,
        category: tr.label,
        label: tr.label,
        series: tr.direction === "emission" ? "방출" : "흡수",
        value: tr.deltaEnergy,
        formatted: `ΔE = ${deltaStr}${layout.energyUnit ? ` ${layout.energyUnit}` : ""}`,
      };
    });
    layout.levels.forEach((lv, j) => {
      out.push({
        index: nTrans + j,
        key: `lv-${lv.id}`,
        category: lv.rightLabel,
        label: lv.rightLabel,
        value: lv.energy,
        formatted: lv.leftRichLabel,
      });
    });
    return out;
  }, [layout, nTrans]);

  const activeTrans = c.active !== null && c.active < nTrans ? layout.transitions[c.active] ?? null : null;
  const activeLevel = c.active !== null && c.active >= nTrans ? layout.levels[c.active - nTrans] ?? null : null;

  let tip: KiceTooltipData | null = null;
  if (activeTrans) {
    const deltaStr = formatKiceNumber(Math.round(activeTrans.deltaEnergy * 1000) / 1000);
    tip = {
      x: activeTrans.x,
      y: Math.min(activeTrans.y1, activeTrans.y2),
      subtitle: activeTrans.direction === "emission" ? "광자 방출 (↓)" : "광자 흡수 (↑)",
      subtitleVoice: "gothic",
      title: activeTrans.richLabel,
      rows: [
        { label: "전이", labelVoice: "gothic", value: `${activeTrans.fromLabel} → ${activeTrans.toLabel}`, strong: true },
        {
          label: "에너지 차",
          labelVoice: "gothic",
          value: layout.energyUnit ? `${deltaStr} ${layout.energyUnit}` : deltaStr,
          strong: true,
        },
      ],
    };
  } else if (activeLevel) {
    tip = {
      x: (activeLevel.barX0 + activeLevel.barX1) / 2,
      y: activeLevel.y,
      title: activeLevel.rightRichLabel,
      rows: [{ label: "에너지", labelVoice: "gothic", value: activeLevel.leftRichLabel, strong: true }],
    };
  }

  const kind = layout.spec.title ? layout.spec.title.replace(/[〈〉]/g, "").trim() : "에너지 준위·전이";
  const desc = props.description ?? `에너지 준위 ${layout.levels.length}개, 전이 ${layout.transitions.length}개.`;
  const levelStroke = Math.max(1.9, layout.theme.stroke.dataLine * 0.8);
  const transStroke = Math.max(1.1, layout.theme.stroke.axis * 0.9);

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
      <SvgAstList nodes={layout.axisNodes} />

      {/* Horizontal energy levels */}
      <g className="kc-energy-levels">
        {m.items.map((it) => {
          if (it.data.kind !== "level") return null;
          const lv = it.data.level;
          const prog = Math.max(0, Math.min(1, it.v[0] ?? 1));
          const x2 = lv.barX0 + (lv.barX1 - lv.barX0) * prog;
          const lvIdx = nTrans + layout.levels.indexOf(lv);
          const isConnected =
            (activeTrans !== null && (activeTrans.from === lv.id || activeTrans.to === lv.id)) ||
            activeLevel?.id === lv.id;
          const op = it.exiting ? 0.35 : c.active !== null && !isConnected ? 0.3 : 1;
          return (
            <g
              key={it.key}
              className="kc-mark"
              opacity={n(op)}
              onPointerEnter={(e) => c.setActive(lvIdx, e.pointerType === "touch" ? "touch" : "pointer")}
              onClick={() => c.click(lvIdx)}
              style={{ cursor: props.onClick ? "pointer" : undefined }}
            >
              <line x1={lv.barX0} y1={crisp(lv.y)} x2={lv.barX1} y2={crisp(lv.y)} stroke="transparent" strokeWidth={12} />
              <line
                x1={lv.barX0}
                y1={crisp(lv.y)}
                x2={n(x2)}
                y2={crisp(lv.y)}
                stroke={layout.theme.ink}
                strokeWidth={isConnected ? levelStroke + 0.9 : levelStroke}
              />
              {lv.rightLabelNode && prog > 0.6 ? (
                <g opacity={n(Math.min(1, (prog - 0.6) / 0.4))}>{renderSvgChild(lv.rightLabelNode, "rl")}</g>
              ) : null}
            </g>
          );
        })}
      </g>

      {/* Left-side energy/fraction labels */}
      <g className="kc-energy-left-labels" style={{ pointerEvents: "none" }}>
        {layout.levels.map((lv) => {
          const isConnected =
            (activeTrans !== null && (activeTrans.from === lv.id || activeTrans.to === lv.id)) ||
            activeLevel?.id === lv.id;
          const op = c.active !== null && !isConnected ? 0.32 : 1;
          return (
            <g key={`ll-${lv.id}`} className="kc-mark" opacity={n(op * m.fade(100, 260))}>
              <SvgAstList nodes={lv.leftLabelNodes} />
            </g>
          );
        })}
      </g>

      {/* Transition arrows traced in physical direction (from -> to) */}
      <g className="kc-energy-transitions">
        {m.items.map((it) => {
          if (it.data.kind !== "transition") return null;
          const tr = it.data.transition;
          const prog = Math.max(0, Math.min(1, it.v[0] ?? 1));
          const drawn = tr.length * prog;
          if (drawn <= 0.01 && prog < 0.999) return null;
          const dash = prog >= 0.999 ? undefined : animatedDashArray(undefined, drawn, tr.length);
          const showArrow = prog >= 0.999 || drawn >= tr.length - 0.5;
          const isActive =
            activeTrans?.key === tr.key ||
            (activeLevel !== null && (tr.from === activeLevel.id || tr.to === activeLevel.id));
          const op = it.exiting ? 0.35 : c.active !== null && !isActive ? 0.28 : 1;
          return (
            <g
              key={it.key}
              className="kc-mark"
              opacity={n(op)}
              onPointerEnter={(e) => c.setActive(tr.ti, e.pointerType === "touch" ? "touch" : "pointer")}
              onClick={() => c.click(tr.ti)}
              style={{ cursor: props.onClick ? "pointer" : undefined }}
            >
              <line x1={tr.x} y1={tr.y1} x2={tr.x} y2={tr.y2} stroke="transparent" strokeWidth={14} />
              <line
                x1={tr.x}
                y1={tr.y1}
                x2={tr.x}
                y2={tr.y2}
                stroke={layout.theme.ink}
                strokeWidth={isActive ? transStroke + 0.85 : transStroke}
                strokeDasharray={dash}
                markerEnd={showArrow ? `url(#${layout.arrowId})` : undefined}
              />
              {showArrow && tr.wavyNode ? renderSvgChild(tr.wavyNode, "wv") : null}
              {showArrow && tr.labelNode ? renderSvgChild(tr.labelNode, "lbl") : null}
            </g>
          );
        })}
      </g>

      <SvgAstList nodes={layout.footerNodes} />
    </KiceChartFrame>
  );
}
