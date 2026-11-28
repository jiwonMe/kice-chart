import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createRoot } from "react-dom/client";
import { renderKiceChart, type KiceChartSpec } from "kice-chart";
import { KiceChart } from "kice-chart/react";
import { ALL_TYPE_FIXTURES } from "./fixtures";

type GroupKey = "all" | "comparison" | "composition" | "related" | "pie" | "piecewise" | "step" | "timeseries" | "function" | "wave" | "vertical" | "scatter" | "science" | "fixtures";
type WheelMode = "pan" | "zoom";

interface CatalogItem {
  id: string;
  key: string;
  group: Exclude<GroupKey, "all">;
  title?: string;
  chartType: string;
  subject: string;
  spec: KiceChartSpec;
  svgW: number;
  svgH: number;
}

interface RawCatalogResponse {
  items: {
    id: string;
    key: string;
    group: string;
    title?: string;
    chartType: string;
    subject: string;
    spec: KiceChartSpec;
  }[];
}

interface PackedCard {
  idx: number;
  item: CatalogItem;
  x: number;
  y: number;
  w: number;
  h: number;
  span: 1 | 2;
}

interface MasonryLayout {
  cards: PackedCard[];
  tileW: number;
  tileH: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cols: number;
}

interface VisibleInstance {
  instanceKey: string;
  idPrefix: string;
  card: PackedCard;
  worldX: number;
  worldY: number;
  distSq: number;
}

interface Camera {
  tx: number;
  ty: number;
  zoom: number;
}

const COL_W = 460;
const GAP = 22;
const HEADER_H = 36;
const PAD_X = 28;
const PAD_Y = 26;
const MIN_ZOOM = 0.12;
const MAX_ZOOM = 3.2;
const INTERACTIVE_ZOOM = 0.34;
const OVERSCAN_PX = 260;
const MAX_VISIBLE_CARDS = 220;

const GROUP_TABS: { key: GroupKey; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "comparison", label: "범주 비교" },
  { key: "composition", label: "누적·구성비" },
  { key: "related", label: "복합·피라미드" },
  { key: "pie", label: "원·도넛" },
  { key: "piecewise", label: "구간별 직선" },
  { key: "step", label: "계단형" },
  { key: "timeseries", label: "시계열·비교선" },
  { key: "function", label: "함수·곡선" },
  { key: "wave", label: "파형·주기" },
  { key: "vertical", label: "연직 분포" },
  { key: "scatter", label: "산점도·경로" },
  { key: "science", label: "과학 특화" },
  { key: "fixtures", label: "픽스처" },
];

const INTERACTIVE_TYPES = new Set([
  "kice-bar",
  "kice-pyramid",
  "kice-combo",
  "kice-pie",
  "kice-line",
  "kice-scatter",
  "kice-phase",
  "kice-energy-level",
  "kice-polar",
  "kice-ts-diagram",
  "kice-contour",
]);

function isInteractiveSpec(spec: KiceChartSpec): boolean {
  if (INTERACTIVE_TYPES.has(spec.type)) return true;
  if (spec.type === "kice-panel") {
    return spec.panels.some((p) => INTERACTIVE_TYPES.has(p.type));
  }
  return false;
}

function measureSpecSize(spec: KiceChartSpec): [number, number] {
  if (spec.width && spec.height) return [spec.width, spec.height];
  try {
    const res = renderKiceChart(spec, { skipValidation: true, idPrefix: "m" });
    return [res.width, res.height];
  } catch {
    return [440, 280];
  }
}

const staticSvgCache = new Map<string, string>();

function getStaticSvg(item: CatalogItem): string {
  const cached = staticSvgCache.get(item.key);
  if (cached) return cached;
  try {
    const safe = `st_${item.key.replace(/[^a-zA-Z0-9]/g, "_")}`;
    const res = renderKiceChart(item.spec, { skipValidation: true, idPrefix: safe });
    staticSvgCache.set(item.key, res.svg);
    return res.svg;
  } catch {
    return "";
  }
}

/**
 * 2D Greedy Pinterest Masonry Packing:
 * Places each chart into the shortest column (with greedy 2-column spanning for
 * extra-wide plates when adjacent columns are nearly level), then centers the
 * resulting 2D sheet around world origin (0, 0).
 */
function packGreedyMasonry(items: CatalogItem[]): MasonryLayout {
  if (items.length === 0) {
    return { cards: [], tileW: COL_W, tileH: 300, minX: -COL_W / 2, minY: -150, maxX: COL_W / 2, maxY: 150, cols: 1 };
  }

  const cols = Math.max(2, Math.min(18, Math.round(Math.sqrt(items.length * 1.45))));
  const colHeights = new Array<number>(cols).fill(0);
  const raw: PackedCard[] = [];

  items.forEach((item, idx) => {
    const aspect = item.svgW / Math.max(1, item.svgH);
    const wantsDouble = aspect >= 1.95 && cols >= 4;

    let span: 1 | 2 = 1;
    let bestCol = 0;
    let bestY = Infinity;

    if (wantsDouble) {
      let pairCol = -1;
      let pairY = Infinity;
      for (let c = 0; c < cols - 1; c++) {
        const diff = Math.abs(colHeights[c] - colHeights[c + 1]);
        const y = Math.max(colHeights[c], colHeights[c + 1]);
        if (diff <= 95 && y < pairY) {
          pairY = y;
          pairCol = c;
        }
      }
      if (pairCol >= 0) {
        span = 2;
        bestCol = pairCol;
        bestY = pairY;
      }
    }

    if (span === 1) {
      for (let c = 0; c < cols; c++) {
        if (colHeights[c] < bestY) {
          bestY = colHeights[c];
          bestCol = c;
        }
      }
    }

    const cardW = span === 2 ? COL_W * 2 + GAP : COL_W;
    const innerW = cardW - PAD_X;
    const scaledH = Math.round((item.svgH / Math.max(1, item.svgW)) * innerW);
    const bodyH = Math.max(150, Math.min(span === 2 ? 480 : 580, scaledH));
    const cardH = HEADER_H + bodyH + PAD_Y;
    const x = bestCol * (COL_W + GAP);
    const y = bestY;

    raw.push({ idx, item, x, y, w: cardW, h: cardH, span });

    const nextY = y + cardH + GAP;
    colHeights[bestCol] = nextY;
    if (span === 2) colHeights[bestCol + 1] = nextY;
  });

  const tileW = cols * COL_W + (cols - 1) * GAP;
  const tileH = Math.max(200, Math.max(...colHeights) - GAP);
  const halfW = tileW / 2;
  const halfH = tileH / 2;

  const cards = raw.map((c) => ({ ...c, x: c.x - halfW, y: c.y - halfH }));
  return {
    cards,
    tileW,
    tileH,
    minX: -halfW,
    minY: -halfH,
    maxX: halfW,
    maxY: halfH,
    cols,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function wrapMod(v: number, span: number): number {
  if (span <= 0) return v;
  return ((v % span) + span) % span;
}

interface PlateCardViewProps {
  inst: VisibleInstance;
  interactive: boolean;
  globalReplay: number;
  onFocusCard: (worldX: number, worldY: number, w: number, h: number) => void;
  onStartHeaderPan: (e: ReactPointerEvent<HTMLDivElement>) => void;
}

const PlateCardView = memo(function PlateCardView({
  inst,
  interactive,
  globalReplay,
  onFocusCard,
  onStartHeaderPan,
}: PlateCardViewProps) {
  const { card, worldX, worldY, idPrefix } = inst;
  const [localReplay, setLocalReplay] = useState(0);
  const [hovered, setHovered] = useState(false);

  const staticHtml = useMemo(() => (interactive ? "" : getStaticSvg(card.item)), [interactive, card.item]);

  return (
    <article
      className={`plate-card${hovered ? " is-active-z" : ""}`}
      style={{
        width: card.w,
        height: card.h,
        transform: `translate3d(${worldX}px, ${worldY}px, 0)`,
      }}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <header
        className="plate-card-head"
        onPointerDown={onStartHeaderPan}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onFocusCard(worldX, worldY, card.w, card.h);
        }}
        title="드래그하여 패닝 · 더블클릭하여 집중 보기"
      >
        <div className="plate-card-meta">
          <span className="plate-card-id">{card.item.id}</span>
          <span className="plate-badge">{card.item.subject}</span>
          <span className="plate-badge kind">{card.item.chartType.replace("kice-", "")}</span>
        </div>
        <div className="plate-card-actions" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="icon-btn"
            title="애니메이션 다시 재생"
            onClick={() => setLocalReplay((v) => v + 1)}
          >
            ↻
          </button>
          <button
            type="button"
            className="icon-btn"
            title="이 차트로 이동·확대"
            onClick={() => onFocusCard(worldX, worldY, card.w, card.h)}
          >
            ⌖
          </button>
        </div>
      </header>
      <div
        className={`plate-card-body${interactive ? "" : " is-overview"}`}
        onClick={
          interactive
            ? undefined
            : (e) => {
                e.stopPropagation();
                onFocusCard(worldX, worldY, card.w, card.h);
              }
        }
      >
        {interactive ? (
          <KiceChart
            spec={card.item.spec}
            idPrefix={idPrefix}
            animateOnView={false}
            replayKey={`${globalReplay}:${localReplay}`}
          />
        ) : (
          <div className="plate-static-svg" dangerouslySetInnerHTML={{ __html: staticHtml }} />
        )}
      </div>
    </article>
  );
});

function InfiniteCanvasApp() {
  const [allItems, setAllItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [group, setGroup] = useState<GroupKey>("all");
  const [query, setQuery] = useState("");
  const [infinite, setInfinite] = useState(true);
  const [wheelMode, setWheelMode] = useState<WheelMode>("pan");
  const [globalReplay, setGlobalReplay] = useState(0);
  const [isPanning, setIsPanning] = useState(false);
  const [spaceDown, setSpaceDown] = useState(false);

  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1280,
    h: typeof window !== "undefined" ? window.innerHeight : 800,
  }));

  // Camera ref mutated at 60/120fps directly on DOM; snapshot synced on rAF for virtualization & HUD
  const camRef = useRef<Camera>({ tx: viewport.w / 2, ty: viewport.h / 2, zoom: 0.78 });
  const [camSnap, setCamSnap] = useState<Camera>(() => ({ ...camRef.current }));

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Drag / inertia / smooth flight refs
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    lastX: number;
    lastY: number;
    lastT: number;
    vx: number;
    vy: number;
  }>({ active: false, pointerId: -1, lastX: 0, lastY: 0, lastT: 0, vx: 0, vy: 0 });
  const inertiaRafRef = useRef<number>(0);
  const flyRafRef = useRef<number>(0);
  const snapRafRef = useRef<number>(0);
  const spaceRef = useRef(false);

  // Load interactive bar-family catalog
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const resp = await fetch("/@kice-dev/catalog.json");
        if (!resp.ok) throw new Error(`카탈로그 로드 실패 (${resp.status})`);
        const data = (await resp.json()) as RawCatalogResponse;

        const catalogInteractive: CatalogItem[] = [];
        for (const raw of data.items) {
          if (!isInteractiveSpec(raw.spec)) continue;
          const [svgW, svgH] = measureSpecSize(raw.spec);
          catalogInteractive.push({
            id: raw.id,
            key: raw.key,
            group: (raw.group === "comparison" || raw.group === "composition" || raw.group === "related" || raw.group === "pie" || raw.group === "piecewise" || raw.group === "step" || raw.group === "timeseries" || raw.group === "function" || raw.group === "wave" || raw.group === "vertical" || raw.group === "scatter" || raw.group === "science"
              ? raw.group
              : "fixtures") as Exclude<GroupKey, "all">,
            title: raw.title,
            chartType: raw.chartType,
            subject: raw.subject,
            spec: raw.spec,
            svgW,
            svgH,
          });
        }

        const fixtureInteractive: CatalogItem[] = [];
        for (const f of ALL_TYPE_FIXTURES) {
          if (!isInteractiveSpec(f.spec)) continue;
          const [svgW, svgH] = measureSpecSize(f.spec);
          fixtureInteractive.push({
            id: f.id,
            key: `fixtures/${f.id}`,
            group: "fixtures",
            title: `${f.title} (${f.sourceId})`,
            chartType: f.spec.type,
            subject: f.subject,
            spec: f.spec,
            svgW,
            svgH,
          });
        }

        if (!alive) return;
        setAllItems([...catalogInteractive, ...fixtureInteractive]);
        setLoading(false);
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Track window size
  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (group !== "all" && item.group !== group) return false;
      if (q) {
        const hay = `${item.id} ${item.title ?? ""} ${item.subject} ${item.chartType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, group, query]);

  const masonry = useMemo(() => packGreedyMasonry(filteredItems), [filteredItems]);

  const applyCameraDom = useCallback((cam: Camera) => {
    const world = worldRef.current;
    if (world) {
      world.style.transform = `translate3d(${cam.tx.toFixed(2)}px, ${cam.ty.toFixed(2)}px, 0) scale(${cam.zoom.toFixed(4)})`;
    }
    const vp = viewportRef.current;
    if (vp) {
      const gridStep = Math.max(12, Math.min(84, 28 * cam.zoom));
      vp.style.backgroundSize = `${gridStep.toFixed(2)}px ${gridStep.toFixed(2)}px`;
      vp.style.backgroundPosition = `${(cam.tx % gridStep).toFixed(2)}px ${(cam.ty % gridStep).toFixed(2)}px`;
    }
  }, []);

  const scheduleSnapSync = useCallback(() => {
    if (snapRafRef.current) return;
    snapRafRef.current = requestAnimationFrame(() => {
      snapRafRef.current = 0;
      setCamSnap({ ...camRef.current });
    });
  }, []);

  const cancelMotion = useCallback(() => {
    if (inertiaRafRef.current) {
      cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = 0;
    }
    if (flyRafRef.current) {
      cancelAnimationFrame(flyRafRef.current);
      flyRafRef.current = 0;
    }
  }, []);

  const setCameraImmediate = useCallback(
    (next: Camera) => {
      camRef.current = next;
      applyCameraDom(next);
      scheduleSnapSync();
    },
    [applyCameraDom, scheduleSnapSync],
  );

  const flyTo = useCallback(
    (worldX: number, worldY: number, targetZoom: number, durationMs = 360) => {
      cancelMotion();
      const z = clamp(targetZoom, MIN_ZOOM, MAX_ZOOM);
      const start = { ...camRef.current };
      const goal: Camera = {
        tx: viewport.w / 2 - worldX * z,
        ty: viewport.h / 2 - worldY * z,
        zoom: z,
      };
      const t0 = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / durationMs);
        const e = 1 - Math.pow(1 - p, 3);
        const cur: Camera = {
          tx: start.tx + (goal.tx - start.tx) * e,
          ty: start.ty + (goal.ty - start.ty) * e,
          zoom: start.zoom + (goal.zoom - start.zoom) * e,
        };
        setCameraImmediate(cur);
        if (p < 1) flyRafRef.current = requestAnimationFrame(step);
        else flyRafRef.current = 0;
      };
      flyRafRef.current = requestAnimationFrame(step);
    },
    [cancelMotion, setCameraImmediate, viewport.w, viewport.h],
  );

  const zoomAt = useCallback(
    (clientX: number, clientY: number, factor: number) => {
      cancelMotion();
      const cur = camRef.current;
      const nextZoom = clamp(cur.zoom * factor, MIN_ZOOM, MAX_ZOOM);
      if (Math.abs(nextZoom - cur.zoom) < 1e-6) return;
      const wx = (clientX - cur.tx) / cur.zoom;
      const wy = (clientY - cur.ty) / cur.zoom;
      setCameraImmediate({
        tx: clientX - wx * nextZoom,
        ty: clientY - wy * nextZoom,
        zoom: nextZoom,
      });
    },
    [cancelMotion, setCameraImmediate],
  );

  const fitAll = useCallback(() => {
    const padX = 110;
    const padY = 120;
    const zx = (viewport.w - padX * 2) / Math.max(1, masonry.tileW);
    const zy = (viewport.h - padY * 2) / Math.max(1, masonry.tileH);
    const targetZ = clamp(Math.min(zx, zy), MIN_ZOOM, 1.0);
    flyTo(0, 0, targetZ, 420);
  }, [flyTo, masonry.tileW, masonry.tileH, viewport.w, viewport.h]);

  const handleFocusCard = useCallback(
    (worldX: number, worldY: number, w: number, h: number) => {
      const targetZ = clamp(Math.min((viewport.w * 0.65) / w, (viewport.h * 0.72) / h), 0.85, 1.35);
      flyTo(worldX + w / 2, worldY + h / 2, targetZ, 380);
    },
    [flyTo, viewport.w, viewport.h],
  );

  // Sync initial DOM transform on mount
  useEffect(() => {
    applyCameraDom(camRef.current);
  }, [applyCameraDom]);

  // Center camera cleanly when filter changes
  useEffect(() => {
    if (loading || masonry.cards.length === 0) return;
    flyTo(0, 0, clamp(masonry.cards.length <= 12 ? 0.92 : 0.76, MIN_ZOOM, 1.1), 320);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, loading]);

  // Wheel pan & cursor-anchored zoom (non-passive so pinch-zoom does not scale browser chrome)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelMotion();
      const shouldZoom = e.ctrlKey || e.metaKey || wheelMode === "zoom";
      if (shouldZoom) {
        const intensity = e.ctrlKey ? 0.0085 : 0.0018;
        const factor = Math.exp(-e.deltaY * intensity);
        zoomAt(e.clientX, e.clientY, factor);
      } else {
        const cur = camRef.current;
        setCameraImmediate({
          tx: cur.tx - e.deltaX,
          ty: cur.ty - e.deltaY,
          zoom: cur.zoom,
        });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [cancelMotion, setCameraImmediate, wheelMode, zoomAt]);

  // Pointer drag panning + release inertia
  const startPan = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.button !== 1) return;
      cancelMotion();
      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        lastX: e.clientX,
        lastY: e.clientY,
        lastT: performance.now(),
        vx: 0,
        vy: 0,
      };
      setIsPanning(true);
      viewportRef.current?.setPointerCapture(e.pointerId);
    },
    [cancelMotion],
  );

  const onViewportPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      const isMiddle = e.button === 1;
      const onBackground = target === viewportRef.current || target === worldRef.current;
      if (isMiddle || spaceRef.current || onBackground) {
        e.preventDefault();
        startPan(e);
      }
    },
    [startPan],
  );

  const onHeaderPan = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      startPan(e);
    },
    [startPan],
  );

  const onViewportPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;
      const now = performance.now();
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      const dt = Math.max(4, now - d.lastT);
      d.vx = d.vx * 0.5 + (dx / dt) * 16 * 0.5;
      d.vy = d.vy * 0.5 + (dy / dt) * 16 * 0.5;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      d.lastT = now;

      const cur = camRef.current;
      setCameraImmediate({ tx: cur.tx + dx, ty: cur.ty + dy, zoom: cur.zoom });
    },
    [setCameraImmediate],
  );

  const endPan = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;
      d.active = false;
      setIsPanning(false);
      if (viewportRef.current?.hasPointerCapture(e.pointerId)) {
        viewportRef.current.releasePointerCapture(e.pointerId);
      }
      // Subtle damped glide if released with speed
      let vx = d.vx;
      let vy = d.vy;
      if (performance.now() - d.lastT < 60 && Math.hypot(vx, vy) > 1.2) {
        const glide = () => {
          vx *= 0.91;
          vy *= 0.91;
          if (Math.hypot(vx, vy) < 0.25) {
            inertiaRafRef.current = 0;
            return;
          }
          const cur = camRef.current;
          setCameraImmediate({ tx: cur.tx + vx, ty: cur.ty + vy, zoom: cur.zoom });
          inertiaRafRef.current = requestAnimationFrame(glide);
        };
        inertiaRafRef.current = requestAnimationFrame(glide);
      }
    },
    [setCameraImmediate],
  );

  // Keyboard shortcuts & Space-hand pan
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (e.code === "Space" && !typing && !e.repeat) {
        e.preventDefault();
        spaceRef.current = true;
        setSpaceDown(true);
        return;
      }
      if (typing) return;

      // Let focused charts handle arrow keys natively for accessibility
      if ((e.target as HTMLElement | null)?.closest(".kc-root")) return;

      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomAt(viewport.w / 2, viewport.h / 2, 1.22);
      } else if (e.key === "-") {
        e.preventDefault();
        zoomAt(viewport.w / 2, viewport.h / 2, 1 / 1.22);
      } else if (e.key === "0") {
        e.preventDefault();
        flyTo(0, 0, 1.0);
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        fitAll();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        setGlobalReplay((v) => v + 1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const step = 180;
        const cur = camRef.current;
        const dx = e.key === "ArrowLeft" ? step : e.key === "ArrowRight" ? -step : 0;
        const dy = e.key === "ArrowUp" ? step : e.key === "ArrowDown" ? -step : 0;
        setCameraImmediate({ tx: cur.tx + dx, ty: cur.ty + dy, zoom: cur.zoom });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        spaceRef.current = false;
        setSpaceDown(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [fitAll, flyTo, setCameraImmediate, viewport.w, viewport.h, zoomAt]);

  useEffect(() => () => {
    cancelMotion();
    if (snapRafRef.current) cancelAnimationFrame(snapRafRef.current);
  }, [cancelMotion]);

  // Compute viewport-culled 2D infinite tiled cards
  const visibleCards = useMemo<VisibleInstance[]>(() => {
    if (masonry.cards.length === 0) return [];
    const { tx, ty, zoom } = camSnap;
    const minX = (-tx - OVERSCAN_PX) / zoom;
    const maxX = (viewport.w - tx + OVERSCAN_PX) / zoom;
    const minY = (-ty - OVERSCAN_PX) / zoom;
    const maxY = (viewport.h - ty + OVERSCAN_PX) / zoom;
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    const strideX = masonry.tileW + GAP;
    const strideY = masonry.tileH + GAP;

    let tx0 = 0, tx1 = 0, ty0 = 0, ty1 = 0;
    if (infinite) {
      tx0 = Math.floor((minX - masonry.maxX) / strideX);
      tx1 = Math.ceil((maxX - masonry.minX) / strideX);
      ty0 = Math.floor((minY - masonry.maxY) / strideY);
      ty1 = Math.ceil((maxY - masonry.minY) / strideY);
      // Cap tile neighborhood when zoomed far out
      const maxSpan = 2;
      const cxTile = Math.round(centerX / strideX);
      const cyTile = Math.round(centerY / strideY);
      tx0 = Math.max(tx0, cxTile - maxSpan);
      tx1 = Math.min(tx1, cxTile + maxSpan);
      ty0 = Math.max(ty0, cyTile - maxSpan);
      ty1 = Math.min(ty1, cyTile + maxSpan);
    }

    const out: VisibleInstance[] = [];
    for (let tY = ty0; tY <= ty1; tY++) {
      // Subtle brick stagger on odd infinite rows so repeating tiles feel organic
      const rowShiftX = infinite && (tY & 1) !== 0 ? Math.round(strideX * 0.35) : 0;
      const offY = tY * strideY;
      for (let tX = tx0 - (rowShiftX ? 1 : 0); tX <= tx1 + (rowShiftX ? 1 : 0); tX++) {
        const offX = tX * strideX + rowShiftX;
        const tileMinX = masonry.minX + offX;
        const tileMaxX = masonry.maxX + offX;
        const tileMinY = masonry.minY + offY;
        const tileMaxY = masonry.maxY + offY;
        if (tileMaxX < minX || tileMinX > maxX || tileMaxY < minY || tileMinY > maxY) continue;

        for (const card of masonry.cards) {
          const wx = card.x + offX;
          const wy = card.y + offY;
          if (wx + card.w < minX || wx > maxX || wy + card.h < minY || wy > maxY) continue;
          const dx = wx + card.w / 2 - centerX;
          const dy = wy + card.h / 2 - centerY;
          const idTx = tX < 0 ? `m${-tX}` : `${tX}`;
          const idTy = tY < 0 ? `m${-tY}` : `${tY}`;
          out.push({
            instanceKey: `${tX}:${tY}:${card.item.key}`,
            idPrefix: `cv_${idTx}_${idTy}_${card.idx}`,
            card,
            worldX: wx,
            worldY: wy,
            distSq: dx * dx + dy * dy,
          });
        }
      }
    }

    if (out.length > MAX_VISIBLE_CARDS) {
      out.sort((a, b) => a.distSq - b.distSq);
      return out.slice(0, MAX_VISIBLE_CARDS);
    }
    return out;
  }, [masonry, camSnap, viewport.w, viewport.h, infinite]);

  const interactiveLod = camSnap.zoom >= INTERACTIVE_ZOOM;

  // Minimap geometry
  const miniW = 196;
  const miniH = Math.round(clamp((masonry.tileH / Math.max(1, masonry.tileW)) * miniW, 96, 152));
  const miniPad = 6;
  const miniScale = Math.min((miniW - miniPad * 2) / Math.max(1, masonry.tileW), (miniH - miniPad * 2) / Math.max(1, masonry.tileH));
  const miniOffX = (miniW - masonry.tileW * miniScale) / 2;
  const miniOffY = (miniH - masonry.tileH * miniScale) / 2;

  const jumpFromMinimap = (e: ReactPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const wx = masonry.minX + (mx - miniOffX) / miniScale;
    const wy = masonry.minY + (my - miniOffY) / miniScale;
    const cur = camRef.current;
    setCameraImmediate({
      tx: viewport.w / 2 - wx * cur.zoom,
      ty: viewport.h / 2 - wy * cur.zoom,
      zoom: cur.zoom,
    });
  };

  // Current viewport box projected onto primary tile minimap
  const strideX = masonry.tileW + GAP;
  const strideY = masonry.tileH + GAP;
  const vpWorldW = viewport.w / camSnap.zoom;
  const vpWorldH = viewport.h / camSnap.zoom;
  const rawCenterX = (viewport.w / 2 - camSnap.tx) / camSnap.zoom;
  const rawCenterY = (viewport.h / 2 - camSnap.ty) / camSnap.zoom;
  const mappedCenterX = infinite ? masonry.minX + wrapMod(rawCenterX - masonry.minX, strideX) : rawCenterX;
  const mappedCenterY = infinite ? masonry.minY + wrapMod(rawCenterY - masonry.minY, strideY) : rawCenterY;
  const miniVpX = miniOffX + (mappedCenterX - vpWorldW / 2 - masonry.minX) * miniScale;
  const miniVpY = miniOffY + (mappedCenterY - vpWorldH / 2 - masonry.minY) * miniScale;
  const miniVpW = vpWorldW * miniScale;
  const miniVpH = vpWorldH * miniScale;

  return (
    <>
      <div
        ref={viewportRef}
        className={`canvas-viewport${isPanning ? " is-panning" : ""}${spaceDown ? " is-space" : ""}`}
        onPointerDown={onViewportPointerDown}
        onPointerMove={onViewportPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
      >
        <div ref={worldRef} className="canvas-world">
          {visibleCards.map((inst) => (
            <PlateCardView
              key={inst.instanceKey}
              inst={inst}
              interactive={interactiveLod}
              globalReplay={globalReplay}
              onFocusCard={handleFocusCard}
              onStartHeaderPan={onHeaderPan}
            />
          ))}
        </div>
      </div>

      {/* Top Floating HUD */}
      <header className="hud-top">
        <div className="hud-panel">
          <div className="hud-brand">
            <span className="hud-mark" aria-hidden="true">
              K
            </span>
            <span className="hud-title">KICE Infinite Canvas</span>
          </div>
          <a className="hud-link" href="./index.html">
            ← 대조 워크벤치
          </a>
          <div className="hud-tabs" role="tablist" aria-label="도판 분류">
            {GROUP_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={group === tab.key}
                className={`hud-tab${group === tab.key ? " active" : ""}`}
                onClick={() => setGroup(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="hud-panel">
          <input
            ref={searchRef}
            type="search"
            className="hud-search"
            placeholder="문항 ID·과목 검색 (/ · Enter 이동)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && masonry.cards.length > 0) {
                const first = masonry.cards[0];
                handleFocusCard(first.x, first.y, first.w, first.h);
              }
            }}
          />
          <span className="hud-pill" title="전체 / 현재 화면에 마운트된 인터랙티브 도판 수">
            {visibleCards.length} 화면 · {filteredItems.length}종 · {masonry.cols}열
          </span>
          <span className="hud-pill" title={interactiveLod ? "호버·툴팁·스프링 활성" : "축소 개요 모드 (클릭하면 확대)"}>
            {interactiveLod ? "Interactive" : "Overview"}
          </span>
        </div>
      </header>

      {/* Bottom-Left Interactive Minimap */}
      {masonry.cards.length > 0 ? (
        <aside className="minimap" aria-label="캔버스 미니맵">
          <div className="minimap-head">
            <span>MINIMAP {infinite ? "∞" : "1×1"}</span>
            <span>
              {Math.round(rawCenterX)}, {Math.round(rawCenterY)}
            </span>
          </div>
          <svg
            className="minimap-svg"
            width={miniW}
            height={miniH}
            viewBox={`0 0 ${miniW} ${miniH}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              jumpFromMinimap(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) jumpFromMinimap(e);
            }}
          >
            {masonry.cards.map((c) => (
              <rect
                key={c.idx}
                x={miniOffX + (c.x - masonry.minX) * miniScale}
                y={miniOffY + (c.y - masonry.minY) * miniScale}
                width={Math.max(2, c.w * miniScale)}
                height={Math.max(2, c.h * miniScale)}
                rx={1}
                fill="#c7c1b4"
                stroke="#ffffff"
                strokeWidth={0.4}
              />
            ))}
            <rect
              x={miniVpX}
              y={miniVpY}
              width={Math.max(6, miniVpW)}
              height={Math.max(6, miniVpH)}
              fill="rgba(21, 21, 19, 0.1)"
              stroke="#151513"
              strokeWidth={1.3}
              rx={1.5}
            />
          </svg>
        </aside>
      ) : null}

      {/* Bottom-Right Camera & Replay Controls */}
      <div className="hud-bottom-right">
        <div className="hud-panel">
          <button
            type="button"
            className={`hud-btn${infinite ? " active" : ""}`}
            onClick={() => setInfinite((v) => !v)}
            title="2차원 무한 타일 격자 토글"
          >
            ∞ 무한
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={() => setWheelMode((m) => (m === "pan" ? "zoom" : "pan"))}
            title="마우스 휠 기본 동작 전환 (트랙패드 핀치는 항상 줌)"
          >
            휠: {wheelMode === "pan" ? "패닝" : "줌"}
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={() => setGlobalReplay((v) => v + 1)}
            title="화면 내 애니메이션 다시 재생 (R)"
          >
            ↻ 재생
          </button>
          <button type="button" className="hud-btn" onClick={() => zoomAt(viewport.w / 2, viewport.h / 2, 1 / 1.25)} title="축소 (-)">
            −
          </button>
          <span className="hud-zoom-val">{Math.round(camSnap.zoom * 100)}%</span>
          <button type="button" className="hud-btn" onClick={() => zoomAt(viewport.w / 2, viewport.h / 2, 1.25)} title="확대 (+)">
            +
          </button>
          <button type="button" className="hud-btn" onClick={() => flyTo(0, 0, 1.0)} title="원점 100% (0)">
            100%
          </button>
          <button type="button" className="hud-btn" onClick={fitAll} title="전체 맞추기 (F)">
            Fit
          </button>
        </div>
        <div className="hud-hint">
          <span>배경·헤더 드래그 / <kbd>Space</kbd>+드래그 패닝</span>
          <span><kbd>Ctrl</kbd>+휠·핀치 줌</span>
          <span><kbd>F</kbd> 전체</span>
          <span><kbd>0</kbd> 100%</span>
          <span><kbd>R</kbd> 재생</span>
        </div>
      </div>

      {loading ? <div className="canvas-status">인터랙티브 KICE 도판 2D 격자 배치 중…</div> : null}
      {error ? <div className="canvas-status">오류: {error}</div> : null}
      {!loading && !error && filteredItems.length === 0 ? (
        <div className="canvas-status">조건에 맞는 인터랙티브 도판이 없습니다.</div>
      ) : null}
    </>
  );
}

createRoot(document.getElementById("root")!).render(<InfiniteCanvasApp />);
