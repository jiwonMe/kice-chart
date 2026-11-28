import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isBrowser, now, useIsoLayoutEffect } from "./hooks";
import { MotionEngine, subscribeTick, type EasingName, type Mark, type MotionItem } from "./motion";

export interface UseMotionOptions {
  enabled: boolean;
  active: boolean;
  near?: boolean;
  replayKey?: unknown;
  dataKey?: unknown;
  easing?: EasingName;
  duration?: number;
  stagger?: number;
}

export interface MotionState<M> {
  items: MotionItem<M>[];
  get: (key: string) => number[] | undefined;
  elapsed: number;
  fade: (delay: number, len?: number) => number;
  waiting: boolean;
  animating: boolean;
  generation: number;
}

type Phase = "init" | "idle" | "running" | "done";

function uniqueMarkKeys<M>(marks: Mark<M>[]): Mark<M>[] {
  const seen = new Map<string, number>();
  let dup = false;
  for (const m of marks) {
    const c = (seen.get(m.key) ?? 0) + 1;
    seen.set(m.key, c);
    if (c > 1) dup = true;
  }
  if (!dup) return marks;
  seen.clear();
  return marks.map((m) => {
    const c = (seen.get(m.key) ?? 0) + 1;
    seen.set(m.key, c);
    return c > 1 ? { ...m, key: `${m.key}#${c}` } : m;
  });
}

export function useMotion<M>(input: Mark<M>[], opts: UseMotionOptions): MotionState<M> {
  const marks = useMemo(() => uniqueMarkKeys(input), [input]);
  const { enabled, active, near = true, replayKey, dataKey, easing = "spring", duration = 750, stagger = 0 } = opts;
  const engineRef = useRef<MotionEngine<M> | null>(null);
  const phase = useRef<Phase>("init");
  const lastMarks = useRef<Mark<M>[] | null>(null);
  const lastData = useRef<unknown>(dataKey);
  const lastReplay = useRef<unknown>(replayKey);
  const pendingReplay = useRef(false);
  const generation = useRef(0);
  const [, setFrame] = useState(0);
  const unsub = useRef<(() => void) | null>(null);
  const alive = useRef(true);

  if (!engineRef.current) {
    engineRef.current = new MotionEngine<M>();
    engineRef.current.configure(easing, duration);
    engineRef.current.snap(marks);
    lastMarks.current = marks;
  }
  const engine = engineRef.current;
  engine.configure(easing, duration);

  if (lastMarks.current !== marks) {
    const p = phase.current;
    const dataChanged = !Object.is(lastData.current, dataKey);
    if (!engine.sameTargets(marks)) {
      if (!enabled || p === "init") engine.snap(marks);
      else if (p === "idle") engine.hold(marks);
      else if (p === "running" || dataChanged) engine.update(marks, now(), stagger);
      else engine.snap(marks);
    } else {
      engine.refreshData(marks);
    }
    lastMarks.current = marks;
    lastData.current = dataKey;
  }

  const tick = useRef<(t: number) => boolean>(() => false);
  tick.current = (t: number) => {
    if (!alive.current) return false;
    const moving = engine.step(t);
    if (!moving && phase.current === "running") phase.current = "done";
    setFrame((f) => (f + 1) % 1e9);
    if (!moving) unsub.current = null;
    return moving;
  };

  const ensureTicking = useCallback(() => {
    if (!isBrowser || unsub.current || !engine.animating) return;
    const fn = (t: number) => tick.current(t);
    unsub.current = subscribeTick(fn);
  }, [engine]);

  useIsoLayoutEffect(() => {
    const replayChanged = !Object.is(lastReplay.current, replayKey);
    lastReplay.current = replayKey;
    if (!enabled) {
      if (phase.current !== "done" || engine.animating) {
        engine.snap(lastMarks.current ?? marks);
        phase.current = "done";
        setFrame((f) => f + 1);
      }
      return;
    }
    if (phase.current === "init" || (replayChanged && near)) {
      engine.hold(lastMarks.current ?? marks);
      phase.current = "idle";
      pendingReplay.current = false;
      setFrame((f) => f + 1);
    } else if (replayChanged) {
      pendingReplay.current = true;
    }
  }, [enabled, replayKey]);

  useIsoLayoutEffect(() => {
    if (!enabled || !near || !pendingReplay.current) return;
    pendingReplay.current = false;
    engine.hold(lastMarks.current ?? marks);
    phase.current = "idle";
    setFrame((f) => f + 1);
  }, [near, enabled]);

  useEffect(() => {
    if (enabled && active && phase.current === "idle") {
      engine.start(now());
      generation.current += 1;
      phase.current = "running";
      ensureTicking();
      setFrame((f) => f + 1);
    }
  }, [enabled, active, replayKey, engine, ensureTicking]);

  useEffect(() => {
    if (engine.animating) ensureTicking();
  });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      unsub.current?.();
      unsub.current = null;
    };
  }, []);

  const t = now();
  const elapsed = engine.elapsed(t);
  const waiting = enabled && phase.current === "idle";
  return {
    items: engine.items(),
    get: (key) => engine.get(key),
    elapsed: waiting ? 0 : elapsed,
    fade: (delay, len = 320) => {
      if (waiting) return 0;
      if (!Number.isFinite(elapsed)) return 1;
      return Math.max(0, Math.min(1, (elapsed - delay) / len));
    },
    waiting,
    animating: engine.animating,
    generation: generation.current,
  };
}
