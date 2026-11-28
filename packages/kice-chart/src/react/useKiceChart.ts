import { useCallback, useRef, useState } from "react";
import { isBrowser, useKiceReplayKey, useReducedMotion, useViewport } from "./hooks";
import type { UseMotionOptions } from "./useMotion";
import type { KiceBaseReactProps, KiceChartEvent } from "./types";

export type KiceActiveVia = "pointer" | "keyboard" | "touch";

export interface KiceChartCtx {
  node: HTMLDivElement | null;
  ref: (el: HTMLDivElement | null) => void;
  motion: UseMotionOptions;
  active: number | null;
  via: KiceActiveVia | null;
  setActive: (index: number | null, via?: KiceActiveVia) => void;
  click: (index: number) => void;
  events: { current: KiceChartEvent[] };
  hoveredSeries: number | null;
  setHoveredSeries: (seriesIndex: number | null) => void;
  showTooltip: boolean;
  interactiveLegend: boolean;
  reduced: boolean;
}

export interface KiceChartSetupDefaults {
  duration?: number;
  stagger?: number;
  dataKey: string;
}

export function useKiceChart(props: KiceBaseReactProps, defaults: KiceChartSetupDefaults): KiceChartCtx {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => {
    setNode(el);
  }, []);

  const reduced = useReducedMotion(props.reducedMotion ?? "auto");
  const enabled = props.animate !== false && !reduced && isBrowser;
  const view = useViewport(node, props.animateOnView !== false && enabled);
  const replayKey = useKiceReplayKey(props.replayKey);

  const [active, setActiveState] = useState<number | null>(null);
  const [via, setVia] = useState<KiceActiveVia | null>(null);
  const [hoveredSeries, setHoveredSeries] = useState<number | null>(null);
  const events = useRef<KiceChartEvent[]>([]);
  const onHover = useRef(props.onHover);
  onHover.current = props.onHover;
  const onClick = useRef(props.onClick);
  onClick.current = props.onClick;

  const lastActive = useRef<number | null>(null);
  const setActive = useCallback((i: number | null, how: KiceActiveVia = "pointer") => {
    if (lastActive.current !== i) {
      lastActive.current = i;
      const ev = i === null ? null : events.current[i] ?? null;
      queueMicrotask(() => onHover.current?.(ev));
    }
    setActiveState(i);
    setVia(i === null ? null : how);
  }, []);

  const click = useCallback((i: number) => {
    const ev = events.current[i];
    if (ev) onClick.current?.(ev);
  }, []);

  const motion: UseMotionOptions = {
    enabled,
    active: view.visible,
    near: view.near,
    replayKey,
    dataKey: defaults.dataKey,
    easing: props.easing ?? "spring",
    duration: props.duration ?? defaults.duration ?? 750,
    stagger: props.stagger ?? defaults.stagger ?? 60,
  };

  return {
    node,
    ref,
    motion,
    active,
    via,
    setActive,
    click,
    events,
    hoveredSeries,
    setHoveredSeries,
    showTooltip: props.tooltip !== false,
    interactiveLegend: props.interactiveLegend !== false,
    reduced,
  };
}
