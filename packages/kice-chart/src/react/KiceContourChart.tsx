import { useId, useMemo } from "react";
import { animatedDashArray } from "../charts/line/geometry";
import { computeKiceContourLayout, type KiceContourLevelLayout } from "../charts/contour";
import { DefsRegistry, n } from "../core/svg";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KiceContourSpec } from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

export interface KiceContourChartProps extends KiceBaseReactProps {
  spec: KiceContourSpec;
}

export function KiceContourChart(props: KiceContourChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const dataKey = useMemo(() => JSON.stringify({ c: spec.contours, g: spec.grid?.levels }), [spec]);
  const c = useKiceChart(props, { duration: 960, stagger: 55, dataKey });

  const layout = useMemo(() => {
    const effective: KiceContourSpec =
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
    return computeKiceContourLayout(effective, new DefsRegistry(prefix), false);
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const stg = c.motion.stagger ?? 55;
  const marks = useMemo<Mark<KiceContourLevelLayout>[]>(
    () =>
      layout.levels.map((lv) => ({
        key: lv.key,
        to: [1],
        from: [0],
        enter: [0],
        exit: [0],
        delay: lv.li * stg,
        data: lv,
      })),
    [layout, stg],
  );

  const m = useMotion(marks, c.motion);

  const events: KiceChartEvent[] = useMemo(
    () =>
      layout.levels.map((lv, i) => ({
        index: i,
        key: lv.key,
        category: lv.label,
        label: `등치선 ${lv.label}`,
        value: lv.level,
        formatted: layout.unit ? `${lv.label} ${layout.unit}` : lv.label,
      })),
    [layout],
  );

  const activeLevel = c.active !== null ? layout.levels[c.active] ?? null : null;

  let tip: KiceTooltipData | null = null;
  if (activeLevel && activeLevel.branches.length > 0) {
    const br = activeLevel.branches[0];
    const signText = activeLevel.level > 0 ? "양(+)" : activeLevel.level < 0 ? "음(−)" : "기준선(0)";
    tip = {
      x: br.midX,
      y: br.midY,
      title: layout.unit ? `${activeLevel.label} ${layout.unit}` : `등치선 ${activeLevel.label}`,
      rows: [
        { label: "구분", labelVoice: "gothic", value: signText, lineStyle: activeLevel.lineStyle, strong: true },
        { label: "분지 수", labelVoice: "gothic", value: `${activeLevel.branches.length}개`, strong: false },
      ],
    };
  }

  const kind = layout.spec.title ? layout.spec.title.replace(/[〈〉]/g, "").trim() : "등치선도";
  const desc = props.description ?? `등치선도. ${layout.levels.length}개 등치선 준위.`;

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

      <g className="kc-contours" clipPath={`url(#${layout.clipId})`}>
        {m.items.map((it) => {
          const lv = it.data;
          const prog = Math.max(0, Math.min(1, it.v[0] ?? 1));
          const isDirect = c.active === lv.li;
          const op = it.exiting ? 0.3 : activeLevel !== null && !isDirect ? 0.26 : 1;
          const sw = isDirect ? lv.strokeWidth + 1.0 : lv.strokeWidth;
          return (
            <g
              key={it.key}
              className="kc-mark"
              opacity={n(op)}
              onPointerEnter={(e) => c.setActive(lv.li, e.pointerType === "touch" ? "touch" : "pointer")}
              onClick={() => c.click(lv.li)}
              style={{ cursor: props.onClick ? "pointer" : undefined }}
            >
              {lv.branches.map((br, bi) => {
                const drawn = br.length * prog;
                if (drawn <= 0.01 && prog < 0.999) return null;
                const dash = prog >= 0.999 ? lv.dashArray : animatedDashArray(lv.dashArray, drawn, br.length);
                return (
                  <g key={bi}>
                    <path d={br.d} fill="none" stroke="transparent" strokeWidth={10} />
                    <path d={br.d} fill="none" stroke={layout.theme.ink} strokeWidth={sw} strokeDasharray={dash} />
                  </g>
                );
              })}
              {lv.labelNodes.length > 0 && prog > 0.65 ? (
                <g opacity={n(Math.min(1, (prog - 0.65) / 0.35))} style={{ pointerEvents: "none" }}>
                  <SvgAstList nodes={lv.labelNodes} />
                </g>
              ) : null}
            </g>
          );
        })}
      </g>

      <SvgAstList nodes={layout.overlayNodes} />
      <SvgAstList nodes={layout.footerNodes} />
    </KiceChartFrame>
  );
}
