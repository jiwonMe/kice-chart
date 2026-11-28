import { useId, useMemo, type ReactNode } from "react";
import { computeKicePyramidLayout, type KicePyramidBar } from "../charts/pyramid";
import { DefsRegistry, n } from "../core/svg";
import { resolveKiceTheme, type KiceTheme } from "../core/theme";
import type { KicePyramidSpec } from "../spec/types";
import { KiceChartFrame } from "./KiceChartFrame";
import type { Mark } from "./motion";
import { SvgAstList } from "./svgAst";
import type { KiceBaseReactProps, KiceChartEvent, KiceTooltipData } from "./types";
import { useKiceChart } from "./useKiceChart";
import { useMotion } from "./useMotion";

export interface KicePyramidChartProps extends KiceBaseReactProps {
  spec: KicePyramidSpec;
}

function pyramidDataKey(spec: KicePyramidSpec): string {
  return JSON.stringify({
    l: spec.layout ?? "pyramid",
    r: spec.rows,
    p: spec.panels,
    m: spec.maxValue,
  });
}

function mergeHooks(spec: KicePyramidSpec, props: KiceBaseReactProps): KicePyramidSpec {
  if (!props.mathRenderer && !props.axisTitleRenderer) return spec;
  const merged: Partial<KiceTheme> = {
    ...resolveKiceTheme(spec.theme),
    ...(props.mathRenderer ? { mathRenderer: props.mathRenderer } : {}),
    ...(props.axisTitleRenderer ? { axisTitleRenderer: props.axisTitleRenderer } : {}),
  };
  return { ...spec, theme: merged };
}

export function KicePyramidChart(props: KicePyramidChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const dataKey = useMemo(() => pyramidDataKey(spec), [spec]);
  const c = useKiceChart(props, { duration: 750, stagger: 35, dataKey });

  const layout = useMemo(() => {
    const effective = mergeHooks(spec, { mathRenderer, axisTitleRenderer });
    return computeKicePyramidLayout(effective, new DefsRegistry(prefix), false);
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  const stg = c.motion.stagger ?? 35;
  const marks = useMemo<Mark<KicePyramidBar>[]>(
    () =>
      layout.bars.map((bar) => ({
        key: bar.key,
        to: [bar.y, bar.height, bar.origin, bar.tip],
        from: [bar.y, bar.height, bar.origin, bar.origin],
        enter: [bar.y, bar.height, bar.origin, bar.origin],
        exit: [bar.y, bar.height, bar.origin, bar.origin],
        delay: bar.ri * stg + bar.pi * 80,
        data: bar,
      })),
    [layout, stg],
  );

  const m = useMotion(marks, c.motion);

  const barIndex = useMemo(() => new Map(layout.bars.map((b, i) => [b.key, i])), [layout.bars]);
  const events: KiceChartEvent[] = useMemo(
    () =>
      layout.bars.map((bar, i) => ({
        index: i,
        key: bar.key,
        category: bar.rowLabel,
        label: bar.panelTitle ? `${bar.panelTitle} · ${bar.rowLabel}` : bar.rowLabel,
        series: bar.sideLabel,
        seriesIndex: bar.side < 0 ? 0 : 1,
        categoryIndex: bar.ri,
        value: bar.value,
        formatted: bar.formatted,
      })),
    [layout],
  );

  const activeBar = c.active !== null ? layout.bars[c.active] ?? null : null;

  let tip: KiceTooltipData | null = null;
  if (activeBar) {
    const sub = layout.panels.length > 1 && activeBar.panelRichTitle ? activeBar.panelRichTitle : undefined;
    const subVoice = sub && /^\([가-힣A-Za-z0-9]+\)$/.test(sub.trim()) ? "serif" : "gothic";
    const sideVoice = layout.categorical ? layout.theme.defaultVoice : "gothic";
    tip = {
      x: activeBar.tip,
      y: activeBar.y + activeBar.height / 2,
      subtitle: sub,
      subtitleVoice: subVoice,
      title: activeBar.rowRichLabel,
      titleVoice: layout.theme.defaultVoice,
      rows: [
        { label: activeBar.leftRichLabel, labelVoice: sideVoice, value: activeBar.leftFormatted, fill: activeBar.leftFill, strong: activeBar.side < 0 },
        { label: activeBar.rightRichLabel, labelVoice: sideVoice, value: activeBar.rightFormatted, fill: activeBar.rightFill, strong: activeBar.side > 0 },
      ],
    };
  }

  const kind = layout.spec.title ? layout.spec.title.replace(/[〈〉]/g, "").trim() : "피라미드 막대 차트";
  const desc =
    props.description ??
    `좌우 대칭 막대 차트. ${layout.panels.length}개 패널, ${layout.bars.length}개 막대. ${layout.bars
      .slice(0, 8)
      .map((b) => `${b.rowLabel} ${b.sideLabel} ${b.formatted}`)
      .join(", ")}`;

  // Group animated motion items by panel index while also preserving exiting bars from removed panels
  const itemsByPanel = new Map<number, typeof m.items>();
  for (const it of m.items) {
    const pi = it.data.pi;
    const arr = itemsByPanel.get(pi) ?? [];
    arr.push(it);
    itemsByPanel.set(pi, arr);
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
          <g key={panel.pi} className={panel.className}>
            <SvgAstList nodes={panel.underlayNodes} />
            {panel.rowLabelNodes.map((node, ri) => (node ? <SvgAstList key={`rl-${ri}`} nodes={[node]} /> : null))}

            {panelItems.map((it) => {
              const bar = it.data;
              const [by, bh, origin, tipX] = it.v;
              const idx = it.exiting ? undefined : barIndex.get(it.key);
              const w = Math.abs(tipX - origin);
              const rx = Math.min(origin, tipX);
              const isDirectActive = idx !== undefined && c.active === idx;
              const isRowActive = activeBar !== null && activeBar.pi === bar.pi && activeBar.ri === bar.ri;
              const op = it.exiting ? 0.4 : activeBar === null || isRowActive ? 1 : 0.38;

              const labelFade = it.exiting ? 0 : m.fade(bar.ri * stg + 260, 260);
              let labelEl: ReactNode = null;
              if (bar.labelNodes.length > 0 && labelFade > 0.001) {
                const dx = tipX - bar.tip;
                const transform = Math.abs(dx) > 0.05 ? `translate(${n(dx)}, 0)` : undefined;
                labelEl = (
                  <g opacity={n(labelFade)} transform={transform} style={{ pointerEvents: "none" }}>
                    <SvgAstList nodes={bar.labelNodes} />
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
                      x={n(bar.hitBox.x)}
                      y={n(bar.hitBox.y)}
                      width={Math.max(0, n(bar.hitBox.width))}
                      height={Math.max(0, n(bar.hitBox.height))}
                      fill="transparent"
                    />
                  ) : null}
                  {w > 0 ? (
                    <rect
                      x={n(rx)}
                      y={n(by)}
                      width={n(w)}
                      height={n(bh)}
                      fill={bar.fill}
                      stroke={bar.stroke}
                      strokeWidth={isDirectActive ? Math.max(bar.strokeWidth + 0.6, 1.35) : bar.strokeWidth}
                    />
                  ) : null}
                  {isDirectActive && c.via === "keyboard" && w > 0 ? (
                    <rect
                      x={n(rx - 2)}
                      y={n(by - 2)}
                      width={n(w + 4)}
                      height={n(bh + 4)}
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

            <SvgAstList nodes={panel.overlayNodes} />
          </g>
        );
      })}

      <SvgAstList nodes={layout.footerNodes} />
    </KiceChartFrame>
  );
}
