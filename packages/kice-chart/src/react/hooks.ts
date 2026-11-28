import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from "react";

export const isBrowser = typeof window !== "undefined" && typeof document !== "undefined";

/** useEffect on the server, useLayoutEffect in the browser. */
export const useIsoLayoutEffect = isBrowser ? useLayoutEffect : useEffect;

export function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

/** Context allowing a wrapper (e.g. a Replay button/card) to replay nested KICE charts. */
export const KiceReplayContext = createContext<number | undefined>(undefined);

export function useKiceReplayKey(own: string | number | undefined): string | number | undefined {
  const ctx = useContext(KiceReplayContext);
  if (own !== undefined && ctx !== undefined) return `${own}:${ctx}`;
  return own ?? ctx;
}

/** Counter hook for driving replayKey. */
export function useReplay(): [number, () => void] {
  const [n, setN] = useState(0);
  const replay = useCallback(() => setN((v) => v + 1), []);
  return [n, replay];
}

function thresholdsUpTo(t: number): number[] {
  return [...new Set([0, 0.01, 0.02, 0.05, 0.1, 0.15, 0.2, t].filter((v) => v <= t))].sort((a, b) => a - b);
}

function isShown(
  e: Pick<IntersectionObserverEntry, "isIntersecting" | "intersectionRatio" | "intersectionRect" | "rootBounds">,
  threshold: number,
  enoughPx = Infinity,
): boolean {
  const rootH = e.rootBounds?.height ?? window.innerHeight;
  return e.isIntersecting && (e.intersectionRatio >= threshold || e.intersectionRect.height >= Math.min(rootH * 0.5, enoughPx));
}

const CHART_VIEW = { threshold: 0.25, enoughPx: 96, rootMargin: "0px" } as const;

/**
 * Tracks whether the chart is currently visible in the viewport (`visible`)
 * and whether it is within 240px of entering (`near`).
 */
export function useViewport<T extends Element>(el: T | null, enabled = true): { visible: boolean; near: boolean } {
  const [state, setState] = useState({ visible: !enabled, near: !enabled });
  useEffect(() => {
    if (!enabled) {
      setState({ visible: true, near: true });
      return undefined;
    }
    if (!el) return undefined;
    if (typeof IntersectionObserver === "undefined") {
      setState({ visible: true, near: true });
      return undefined;
    }
    const vis = new IntersectionObserver(
      (entries) => {
        const on = isShown(entries[entries.length - 1], CHART_VIEW.threshold, CHART_VIEW.enoughPx);
        setState((s) => (s.visible === on ? s : { ...s, visible: on, near: s.near || on }));
      },
      { threshold: thresholdsUpTo(CHART_VIEW.threshold), rootMargin: CHART_VIEW.rootMargin },
    );
    const near = new IntersectionObserver(
      (entries) => {
        const e = entries[entries.length - 1];
        setState((s) => (s.near === e.isIntersecting ? s : { ...s, near: e.isIntersecting }));
      },
      { threshold: 0, rootMargin: "240px 0px 240px 0px" },
    );
    vis.observe(el);
    near.observe(el);
    return () => {
      vis.disconnect();
      near.disconnect();
    };
  }, [el, enabled]);
  return state;
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

/** Respects the OS reduced-motion setting unless explicitly overridden by a boolean. */
export function useReducedMotion(pref: "auto" | boolean | undefined = "auto"): boolean {
  const [os, setOs] = useState(() => (isBrowser && typeof window.matchMedia === "function" ? window.matchMedia(REDUCED_QUERY).matches : false));
  useEffect(() => {
    if (pref !== "auto" || !isBrowser || typeof window.matchMedia !== "function") return undefined;
    const mq = window.matchMedia(REDUCED_QUERY);
    const on = () => setOs(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, [pref]);
  if (pref === true) return true;
  if (pref === false) return false;
  return os;
}
