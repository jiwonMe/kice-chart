import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  createKatexRenderer,
  createMathJaxRenderer,
  renderKiceChart,
  type KatexLike,
  type KiceChartSpec,
  type KiceMathRenderer,
  type MathJaxTex2Svg,
} from "kice-chart";
import { KiceChart } from "kice-chart/react";
import { ALL_TYPE_FIXTURES } from "./fixtures";

type CompareMode = "side" | "overlay" | "split";
type MathEngine = "builtin" | "mathjax" | "katex";

interface ReferenceInfo {
  url: string;
  width: number;
  height: number;
  crop: [number, number, number, number] | null;
  fileName: string;
}

interface CatalogItem {
  id: string;
  key: string;
  group: "comparison" | "composition" | "related" | "fixtures" | "pie" | "piecewise" | "step" | "timeseries" | "function" | "wave" | "vertical" | "scatter" | "science";
  title?: string;
  chartType: string;
  year: string | null;
  exam: string | null;
  subject: string;
  categoryFolder: string;
  specPath: string | null;
  editable: boolean;
  spec: KiceChartSpec;
  reference: ReferenceInfo | null;
}

interface ServerCatalog {
  items: CatalogItem[];
  refIndex: Record<string, { url: string; width: number; height: number; folder: string; fileName: string }>;
  counts: { examples: number; references: number };
}

interface State {
  items: CatalogItem[];
  filtered: CatalogItem[];
  group: string;
  subject: string;
  chartType: string;
  query: string;
  mode: CompareMode;
  opacity: number;
  diff: boolean;
  interactive: boolean;
  replayKey: number;
  cols: number;
  mathEngine: MathEngine;
  mathRenderer: KiceMathRenderer | undefined;
  inspectorIdx: number | null;
  inspMode: CompareMode;
  inspOpacity: number;
  inspDiff: boolean;
  inspDx: number;
  inspDy: number;
  inspZoom: number;
  inspNativePx: boolean;
  inspDraftSpec: KiceChartSpec | null;
  inspLastSvg: string;
}

const state: State = {
  items: [],
  filtered: [],
  group: "all",
  subject: "all",
  chartType: "all",
  query: "",
  mode: "side",
  opacity: 55,
  diff: false,
  interactive: true,
  replayKey: 0,
  cols: 2,
  mathEngine: "builtin",
  mathRenderer: undefined,
  inspectorIdx: null,
  inspMode: "side",
  inspOpacity: 55,
  inspDiff: false,
  inspDx: 0,
  inspDy: 0,
  inspZoom: 100,
  inspNativePx: false,
  inspDraftSpec: null,
  inspLastSvg: "",
};

const GROUP_LABELS: Record<CatalogItem["group"], string> = {
  comparison: "범주 비교",
  composition: "누적·구성비",
  related: "복합·피라미드",
  pie: "원·도넛",
  piecewise: "구간별 직선",
  step: "계단형",
  timeseries: "시계열·비교선",
  function: "함수·곡선",
  wave: "파형·주기",
  vertical: "연직 분포",
  scatter: "산점도·경로·버블",
  science: "과학 특화",
  fixtures: "22종 픽스처",
};

// DOM references
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const searchInput = $<HTMLInputElement>("#search-input");
const countPill = $<HTMLElement>("#count-pill");
const groupTabs = $<HTMLElement>("#group-tabs");
const subjectSelect = $<HTMLSelectElement>("#subject-filter");
const typeSelect = $<HTMLSelectElement>("#type-filter");
const mathSelect = $<HTMLSelectElement>("#math-engine");
const gridColsSelect = $<HTMLSelectElement>("#grid-cols");
const opacityCtrl = $<HTMLElement>("#opacity-ctrl");
const opacityInput = $<HTMLInputElement>("#overlay-opacity");
const opacityOut = $<HTMLOutputElement>("#overlay-opacity-val");
const diffCtrl = $<HTMLElement>("#diff-ctrl");
const diffInput = $<HTMLInputElement>("#overlay-diff");
const interactiveInput = $<HTMLInputElement>("#interactive-mode");
const btnReplayAll = $<HTMLButtonElement>("#btn-replay-all");
const statusBanner = $<HTMLElement>("#status-banner");
const cardGrid = $<HTMLElement>("#card-grid");

// Inspector DOM
const inspectorEl = $<HTMLElement>("#inspector");
const inspTitle = $<HTMLElement>("#inspector-title");
const inspSub = $<HTMLElement>("#inspector-sub");
const inspStage = $<HTMLElement>("#insp-stage");
const inspOpacityWrap = $<HTMLElement>("#insp-opacity-wrap");
const inspOpacityInput = $<HTMLInputElement>("#insp-opacity");
const inspOpacityVal = $<HTMLOutputElement>("#insp-opacity-val");
const inspDiffWrap = $<HTMLElement>("#insp-diff-wrap");
const inspDiffInput = $<HTMLInputElement>("#insp-diff");
const inspNudgeWrap = $<HTMLElement>("#insp-nudge-wrap");
const inspDxInput = $<HTMLInputElement>("#insp-dx");
const inspDyInput = $<HTMLInputElement>("#insp-dy");
const inspZoomInput = $<HTMLInputElement>("#insp-zoom");
const inspZoomVal = $<HTMLOutputElement>("#insp-zoom-val");
const inspNativeInput = $<HTMLInputElement>("#insp-native");
const btnInspReplay = $<HTMLButtonElement>("#insp-replay");
const specEditor = $<HTMLTextAreaElement>("#spec-editor");
const editorError = $<HTMLElement>("#editor-error");
const editorFooter = $<HTMLElement>("#editor-footer");
const btnCopySvg = $<HTMLButtonElement>("#btn-copy-svg");
const btnDlSvg = $<HTMLButtonElement>("#btn-dl-svg");
const btnResetSpec = $<HTMLButtonElement>("#btn-reset-spec");
const btnSaveSpec = $<HTMLButtonElement>("#btn-save-spec");
const btnPrev = $<HTMLButtonElement>("#insp-prev");
const btnNext = $<HTMLButtonElement>("#insp-next");
const btnClose = $<HTMLButtonElement>("#insp-close");

function showBanner(msg: string | null, isError = false) {
  if (!msg) {
    statusBanner.hidden = true;
    statusBanner.textContent = "";
    statusBanner.classList.remove("error");
    return;
  }
  statusBanner.hidden = false;
  statusBanner.textContent = msg;
  statusBanner.classList.toggle("error", isError);
}

// ---------------------------------------------------------------------------
// On-demand KaTeX & MathJax CDN loaders (demonstrates pluggable mathRenderer)
// ---------------------------------------------------------------------------

interface WindowWithMath extends Window {
  katex?: KatexLike;
  MathJax?: { tex2svg?: MathJaxTex2Svg; startup?: { promise: Promise<void> } };
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`스크립트 로드 실패: ${src}`));
    document.head.appendChild(s);
  });
}

function loadStylesheet(href: string) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

async function resolveMathEngine(engine: MathEngine): Promise<KiceMathRenderer | undefined> {
  if (engine === "builtin") return undefined;
  const win = window as WindowWithMath;

  if (engine === "katex") {
    loadStylesheet("https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css");
    if (!win.katex) {
      await loadScript("https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js");
    }
    if (!win.katex) throw new Error("KaTeX 객체를 찾을 수 없습니다.");
    return createKatexRenderer(win.katex);
  }

  if (engine === "mathjax") {
    if (!win.MathJax?.tex2svg) {
      await loadScript("https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js");
      await win.MathJax?.startup?.promise;
    }
    if (!win.MathJax?.tex2svg) throw new Error("MathJax.tex2svg를 찾을 수 없습니다.");
    return createMathJaxRenderer((tex, opts) => win.MathJax!.tex2svg!(tex, opts));
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Reference & SVG Plate Rendering
// ---------------------------------------------------------------------------

function escAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function buildReferenceSvgMarkup(ref: ReferenceInfo): string {
  const [x, y, w, h] = ref.crop ?? [0, 0, ref.width || 400, ref.height || 300];
  return `<svg width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}" aria-label="원본 도판"><image width="${ref.width}" height="${ref.height}" href="${escAttr(ref.url)}" /></svg>`;
}

function renderSpecSafe(
  spec: KiceChartSpec,
  idPrefix: string,
): { ok: true; svg: string; width: number; height: number } | { ok: false; error: string } {
  try {
    const res = renderKiceChart(spec, {
      idPrefix,
      mathRenderer: state.mathRenderer,
    });
    return { ok: true, svg: res.svg, width: res.width, height: res.height };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function attachSplitPointer(splitEl: HTMLElement) {
  let dragging = false;
  const update = (clientX: number) => {
    const rect = splitEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    splitEl.style.setProperty("--split-pct", `${pct.toFixed(1)}%`);
  };
  splitEl.addEventListener("pointerdown", (e) => {
    dragging = true;
    splitEl.setPointerCapture(e.pointerId);
    update(e.clientX);
    e.stopPropagation();
  });
  splitEl.addEventListener("pointermove", (e) => {
    if (dragging) update(e.clientX);
  });
  splitEl.addEventListener("pointerup", () => {
    dragging = false;
  });
  splitEl.addEventListener("click", (e) => e.stopPropagation());
}

const gridRoots = new Map<HTMLElement, { root: Root; spec: KiceChartSpec; idPrefix: string }>();
let inspRoot: Root | null = null;
let inspRootHost: HTMLElement | null = null;

function unmountGridRoots() {
  for (const entry of gridRoots.values()) entry.root.unmount();
  gridRoots.clear();
}

function unmountInspectorRoot() {
  if (inspRoot) {
    inspRoot.unmount();
    inspRoot = null;
    inspRootHost = null;
  }
}

function rerenderGridInteractive() {
  for (const { root, spec, idPrefix } of gridRoots.values()) {
    root.render(
      createElement(KiceChart, {
        spec,
        idPrefix,
        mathRenderer: state.mathRenderer,
        replayKey: state.replayKey,
        animateOnView: true,
      }),
    );
  }
}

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

function buildCompareNode(opts: {
  ref: ReferenceInfo | null;
  svg: string;
  spec: KiceChartSpec;
  idPrefix: string;
  interactive: boolean;
  isInspector?: boolean;
  width: number;
  height: number;
  mode: CompareMode;
  opacity: number;
  diff: boolean;
  dx?: number;
  dy?: number;
}): HTMLElement {
  const { ref, svg, spec, idPrefix, interactive, isInspector, width, height, mode, opacity, diff, dx = 0, dy = 0 } = opts;

  if (mode === "side" || !ref) {
    const wrap = document.createElement("div");
    wrap.className = "compare-side";

    const refFig = document.createElement("figure");
    refFig.className = "plate";
    const refBox = document.createElement("div");
    refBox.className = "plate-frame";
    if (ref) {
      refBox.innerHTML = buildReferenceSvgMarkup(ref);
    } else {
      refBox.innerHTML = `<div class="no-ref">로컬 원본 PNG 없음</div>`;
    }
    const refCap = document.createElement("figcaption");
    const refDims = ref ? (ref.crop ? `${ref.crop[2]}×${ref.crop[3]} (crop)` : `${ref.width}×${ref.height}`) : "—";
    refCap.innerHTML = `<span>원본 PNG</span><span>${refDims}</span>`;
    refFig.append(refBox, refCap);

    const svgFig = document.createElement("figure");
    svgFig.className = "plate";
    const useReact = interactive && isInteractiveSpec(spec);
    const svgBox = document.createElement("div");
    svgBox.className = `plate-frame${useReact ? " is-interactive" : ""}`;
    if (useReact) {
      const root = createRoot(svgBox);
      root.render(
        createElement(KiceChart, {
          spec,
          idPrefix,
          mathRenderer: state.mathRenderer,
          replayKey: state.replayKey,
          animateOnView: !isInspector,
        }),
      );
      if (isInspector) {
        inspRoot = root;
        inspRootHost = svgBox;
      } else {
        gridRoots.set(svgBox, { root, spec, idPrefix });
      }
    } else {
      svgBox.innerHTML = svg;
    }
    const svgCap = document.createElement("figcaption");
    svgCap.innerHTML = `<span>${useReact ? "인터랙티브 SVG" : "렌더링 SVG"}</span><span>${Math.round(width)}×${Math.round(height)}</span>`;
    svgFig.append(svgBox, svgCap);

    wrap.append(refFig, svgFig);
    return wrap;
  }

  if (mode === "overlay") {
    const wrap = document.createElement("div");
    wrap.className = `compare-overlay${diff ? " diff" : ""}`;
    wrap.style.setProperty("--overlay-opacity", String(opacity / 100));
    wrap.style.setProperty("--nudge-x", `${dx}px`);
    wrap.style.setProperty("--nudge-y", `${dy}px`);

    const refLayer = document.createElement("div");
    refLayer.className = "layer-ref";
    refLayer.innerHTML = buildReferenceSvgMarkup(ref);

    const svgLayer = document.createElement("div");
    svgLayer.className = "layer-svg";
    svgLayer.innerHTML = svg;

    wrap.append(refLayer, svgLayer);
    return wrap;
  }

  // Split curtain
  const wrap = document.createElement("div");
  wrap.className = "compare-split";
  wrap.style.setProperty("--split-pct", "50%");

  const refLayer = document.createElement("div");
  refLayer.className = "layer-ref";
  refLayer.innerHTML = buildReferenceSvgMarkup(ref);

  const svgLayer = document.createElement("div");
  svgLayer.className = "layer-svg";
  svgLayer.innerHTML = svg;

  const handle = document.createElement("div");
  handle.className = "split-handle";

  const tags = document.createElement("div");
  tags.className = "split-tags";
  tags.innerHTML = `<span>원본 PNG</span><span>렌더링 SVG</span>`;

  wrap.append(refLayer, svgLayer, handle, tags);
  attachSplitPointer(wrap);
  return wrap;
}

// ---------------------------------------------------------------------------
// Lazy Card Grid Rendering
// ---------------------------------------------------------------------------

let cardObserver: IntersectionObserver | null = null;
const renderedCards = new WeakSet<HTMLElement>();

function hydrateCard(card: HTMLElement, item: CatalogItem, idx: number) {
  if (renderedCards.has(card)) return;
  renderedCards.add(card);
  const body = card.querySelector<HTMLElement>(".card-body")!;
  const safePrefix = `c${idx}`;
  const res = renderSpecSafe(item.spec, safePrefix);
  body.innerHTML = "";
  if (!res.ok) {
    const errEl = document.createElement("div");
    errEl.className = "status-banner error";
    errEl.textContent = `렌더링 오류: ${res.error}`;
    body.append(errEl);
    card.querySelector(".card-badges")?.insertAdjacentHTML("beforeend", `<span class="badge err">ERR</span>`);
    return;
  }
  body.append(
    buildCompareNode({
      ref: item.reference,
      svg: res.svg,
      spec: item.spec,
      idPrefix: safePrefix,
      interactive: state.interactive,
      width: res.width,
      height: res.height,
      mode: state.mode,
      opacity: state.opacity,
      diff: state.diff,
    }),
  );
}

function renderGrid() {
  cardObserver?.disconnect();
  unmountGridRoots();
  cardGrid.innerHTML = "";
  cardGrid.className = `grid cols-${state.cols}`;

  const total = state.items.length;
  const shown = state.filtered.length;
  countPill.textContent = `${shown} / ${total}`;

  if (shown === 0) {
    cardGrid.innerHTML = `<div class="card-placeholder">조건에 맞는 도판이 없습니다.</div>`;
    return;
  }

  const itemByEl = new WeakMap<Element, { item: CatalogItem; idx: number }>();
  cardObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const meta = itemByEl.get(entry.target);
        if (meta) {
          hydrateCard(entry.target as HTMLElement, meta.item, meta.idx);
          cardObserver?.unobserve(entry.target);
        }
      }
    },
    { rootMargin: "320px 0px" },
  );

  const frag = document.createDocumentFragment();
  state.filtered.forEach((item, idx) => {
    const card = document.createElement("article");
    card.className = `card${state.interactive && state.mode === "side" && isInteractiveSpec(item.spec) ? " is-interactive" : ""}`;

    const header = document.createElement("header");
    header.className = "card-header";

    const titleWrap = document.createElement("div");
    titleWrap.className = "card-title-wrap";
    const idEl = document.createElement("div");
    idEl.className = "card-id";
    idEl.textContent = item.title ? `${item.id} · ${item.title}` : item.id;
    idEl.title = item.specPath ?? item.id;

    const badges = document.createElement("div");
    badges.className = "card-badges";
    badges.innerHTML =
      `<span class="badge subject">${escAttr(item.subject)}</span>` +
      `<span class="badge">${escAttr(GROUP_LABELS[item.group])}</span>` +
      `<span class="badge">${escAttr(item.chartType)}</span>`;

    titleWrap.append(idEl, badges);

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "btn";
    openBtn.textContent = "편집·확대";
    openBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openInspector(idx);
    });

    header.append(titleWrap, openBtn);

    const body = document.createElement("div");
    body.className = "card-body";
    body.innerHTML = `<div class="card-placeholder">렌더링 대기…</div>`;
    body.addEventListener("click", (e) => {
      if (state.interactive && (e.target as HTMLElement | null)?.closest(".kc-root")) return;
      openInspector(idx);
    });

    card.append(header, body);
    itemByEl.set(card, { item, idx });
    cardObserver!.observe(card);
    frag.append(card);
  });

  cardGrid.append(frag);
}

function applyFilters() {
  const q = state.query.trim().toLowerCase();
  state.filtered = state.items.filter((item) => {
    if (state.group !== "all" && item.group !== state.group) return false;
    if (state.subject !== "all" && item.subject !== state.subject) return false;
    if (state.chartType !== "all" && item.chartType !== state.chartType) return false;
    if (q) {
      const hay = `${item.id} ${item.title ?? ""} ${item.subject} ${item.chartType} ${item.categoryFolder} ${item.specPath ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  renderGrid();
}

function updateModeUI() {
  document.querySelectorAll<HTMLButtonElement>(".seg-btn[data-mode]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === state.mode);
  });
  const isOverlay = state.mode === "overlay";
  opacityCtrl.hidden = !isOverlay;
  diffCtrl.hidden = !isOverlay;
}

// ---------------------------------------------------------------------------
// Focused Inspector + Live JSON Editor
// ---------------------------------------------------------------------------

function syncInspectorControls() {
  document.querySelectorAll<HTMLButtonElement>(".seg-btn[data-insp-mode]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.inspMode === state.inspMode);
  });
  const isOverlay = state.inspMode === "overlay";
  inspOpacityWrap.hidden = !isOverlay;
  inspDiffWrap.hidden = !isOverlay;
  inspNudgeWrap.hidden = !isOverlay;
  inspOpacityInput.value = String(state.inspOpacity);
  inspOpacityVal.textContent = `${state.inspOpacity}%`;
  inspDiffInput.checked = state.inspDiff;
  inspDxInput.value = String(state.inspDx);
  inspDyInput.value = String(state.inspDy);
  inspZoomInput.value = String(state.inspZoom);
  inspZoomVal.textContent = `${state.inspZoom}%`;
  inspNativeInput.checked = state.inspNativePx;
}

function renderInspectorStage(reuseInteractiveRoot = false) {
  if (state.inspectorIdx === null) return;
  const item = state.filtered[state.inspectorIdx];
  const spec = state.inspDraftSpec ?? item.spec;
  const res = renderSpecSafe(spec, "insp");
  if (!res.ok) {
    unmountInspectorRoot();
    inspStage.innerHTML = "";
    editorError.hidden = false;
    editorError.textContent = res.error;
    return;
  }
  editorError.hidden = true;
  state.inspLastSvg = res.svg;

  const useReact = state.interactive && state.inspMode === "side" && isInteractiveSpec(spec);
  if (reuseInteractiveRoot && useReact && inspRoot && inspRootHost && inspStage.contains(inspRootHost)) {
    inspRoot.render(
      createElement(KiceChart, {
        spec,
        idPrefix: "insp",
        mathRenderer: state.mathRenderer,
        replayKey: state.replayKey,
        animateOnView: false,
      }),
    );
    editorFooter.innerHTML = `<span>${escAttr(item.specPath ?? "내장 TypeScript 픽스처")}</span><span>SVG ${Math.round(res.width)}×${Math.round(res.height)} · ${state.mathEngine}</span>`;
    return;
  }

  unmountInspectorRoot();
  inspStage.innerHTML = "";

  const zoomWrap = document.createElement("div");
  zoomWrap.className = `inspector-zoom-wrap${state.inspNativePx ? " native-px" : ""}`;
  zoomWrap.style.transform = `scale(${state.inspZoom / 100})`;
  zoomWrap.append(
    buildCompareNode({
      ref: item.reference,
      svg: res.svg,
      spec,
      idPrefix: "insp",
      interactive: state.interactive,
      isInspector: true,
      width: res.width,
      height: res.height,
      mode: state.inspMode,
      opacity: state.inspOpacity,
      diff: state.inspDiff,
      dx: state.inspDx,
      dy: state.inspDy,
    }),
  );
  inspStage.append(zoomWrap);
  editorFooter.innerHTML = `<span>${escAttr(item.specPath ?? "내장 TypeScript 픽스처")}</span><span>SVG ${Math.round(res.width)}×${Math.round(res.height)} · ${state.mathEngine}</span>`;
}

function openInspector(idx: number) {
  if (idx < 0 || idx >= state.filtered.length) return;
  state.inspectorIdx = idx;
  state.inspMode = state.mode;
  state.inspOpacity = state.opacity;
  state.inspDiff = state.diff;
  state.inspDx = 0;
  state.inspDy = 0;
  state.inspZoom = 100;

  const item = state.filtered[idx];
  state.inspDraftSpec = item.spec;

  inspTitle.textContent = item.title ? `${item.id} · ${item.title}` : item.id;
  inspSub.textContent = `${item.subject} · ${GROUP_LABELS[item.group]} · ${item.chartType}${item.reference ? ` · ${item.reference.fileName}` : ""}`;
  specEditor.value = JSON.stringify(item.spec, null, 2);
  btnSaveSpec.hidden = !item.editable || !item.specPath;
  btnPrev.disabled = idx === 0;
  btnNext.disabled = idx === state.filtered.length - 1;

  syncInspectorControls();
  renderInspectorStage();
  inspectorEl.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeInspector() {
  unmountInspectorRoot();
  state.inspectorIdx = null;
  inspectorEl.hidden = true;
  document.body.style.overflow = "";
}

let editTimer: number | undefined;
specEditor.addEventListener("input", () => {
  window.clearTimeout(editTimer);
  editTimer = window.setTimeout(() => {
    try {
      const parsed = JSON.parse(specEditor.value) as KiceChartSpec;
      state.inspDraftSpec = parsed;
      renderInspectorStage(true);
    } catch (err) {
      editorError.hidden = false;
      editorError.textContent = `JSON 구문 오류: ${err instanceof Error ? err.message : String(err)}`;
    }
  }, 160);
});

btnResetSpec.addEventListener("click", () => {
  if (state.inspectorIdx === null) return;
  const item = state.filtered[state.inspectorIdx];
  state.inspDraftSpec = item.spec;
  specEditor.value = JSON.stringify(item.spec, null, 2);
  renderInspectorStage();
});

btnCopySvg.addEventListener("click", async () => {
  if (!state.inspLastSvg) return;
  await navigator.clipboard.writeText(state.inspLastSvg);
  btnCopySvg.textContent = "복사됨!";
  window.setTimeout(() => {
    btnCopySvg.textContent = "SVG 복사";
  }, 1200);
});

btnDlSvg.addEventListener("click", () => {
  if (state.inspectorIdx === null || !state.inspLastSvg) return;
  const item = state.filtered[state.inspectorIdx];
  const blob = new Blob([state.inspLastSvg], { type: "image/svg+xml;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${item.id}.svg`;
  a.click();
  URL.revokeObjectURL(a.href);
});

btnSaveSpec.addEventListener("click", async () => {
  if (state.inspectorIdx === null || !state.inspDraftSpec) return;
  const item = state.filtered[state.inspectorIdx];
  if (!item.specPath) return;
  btnSaveSpec.disabled = true;
  btnSaveSpec.textContent = "저장 중…";
  try {
    const resp = await fetch("/@kice-dev/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ specPath: item.specPath, spec: state.inspDraftSpec }),
    });
    if (!resp.ok) {
      const err = (await resp.json()) as { error?: string };
      throw new Error(err.error ?? resp.statusText);
    }
    item.spec = state.inspDraftSpec;
    btnSaveSpec.textContent = "저장 완료!";
    renderGrid();
    window.setTimeout(() => {
      btnSaveSpec.textContent = "파일에 저장";
    }, 1200);
  } catch (err) {
    editorError.hidden = false;
    editorError.textContent = `저장 실패: ${err instanceof Error ? err.message : String(err)}`;
    btnSaveSpec.textContent = "파일에 저장";
  } finally {
    btnSaveSpec.disabled = false;
  }
});

btnPrev.addEventListener("click", () => {
  if (state.inspectorIdx !== null && state.inspectorIdx > 0) openInspector(state.inspectorIdx - 1);
});

btnNext.addEventListener("click", () => {
  if (state.inspectorIdx !== null && state.inspectorIdx + 1 < state.filtered.length) openInspector(state.inspectorIdx + 1);
});

btnClose.addEventListener("click", closeInspector);
inspectorEl.addEventListener("click", (e) => {
  if (e.target === inspectorEl) closeInspector();
});

// Inspector mode & visual controls
document.querySelectorAll<HTMLButtonElement>(".seg-btn[data-insp-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.inspMode = btn.dataset.inspMode as CompareMode;
    syncInspectorControls();
    renderInspectorStage();
  });
});

inspOpacityInput.addEventListener("input", () => {
  state.inspOpacity = Number(inspOpacityInput.value);
  inspOpacityVal.textContent = `${state.inspOpacity}%`;
  const overlay = inspStage.querySelector<HTMLElement>(".compare-overlay");
  overlay?.style.setProperty("--overlay-opacity", String(state.inspOpacity / 100));
});

inspDiffInput.addEventListener("change", () => {
  state.inspDiff = inspDiffInput.checked;
  inspStage.querySelector<HTMLElement>(".compare-overlay")?.classList.toggle("diff", state.inspDiff);
});

for (const [input, prop] of [
  [inspDxInput, "--nudge-x"],
  [inspDyInput, "--nudge-y"],
] as const) {
  input.addEventListener("input", () => {
    const val = Number(input.value) || 0;
    if (prop === "--nudge-x") state.inspDx = val;
    else state.inspDy = val;
    inspStage.querySelector<HTMLElement>(".compare-overlay")?.style.setProperty(prop, `${val}px`);
  });
}

inspZoomInput.addEventListener("input", () => {
  state.inspZoom = Number(inspZoomInput.value);
  inspZoomVal.textContent = `${state.inspZoom}%`;
  const wrap = inspStage.querySelector<HTMLElement>(".inspector-zoom-wrap");
  if (wrap) wrap.style.transform = `scale(${state.inspZoom / 100})`;
});

inspNativeInput.addEventListener("change", () => {
  state.inspNativePx = inspNativeInput.checked;
  inspStage.querySelector<HTMLElement>(".inspector-zoom-wrap")?.classList.toggle("native-px", state.inspNativePx);
});

// ---------------------------------------------------------------------------
// Global Toolbar Events & Keyboard Shortcuts
// ---------------------------------------------------------------------------

searchInput.addEventListener("input", () => {
  state.query = searchInput.value;
  applyFilters();
});

groupTabs.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".tab");
  if (!btn?.dataset.group) return;
  state.group = btn.dataset.group;
  groupTabs.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === btn));
  applyFilters();
});

subjectSelect.addEventListener("change", () => {
  state.subject = subjectSelect.value;
  applyFilters();
});

typeSelect.addEventListener("change", () => {
  state.chartType = typeSelect.value;
  applyFilters();
});

gridColsSelect.addEventListener("change", () => {
  state.cols = Number(gridColsSelect.value);
  cardGrid.className = `grid cols-${state.cols}`;
});

document.querySelectorAll<HTMLButtonElement>(".seg-btn[data-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.mode = btn.dataset.mode as CompareMode;
    updateModeUI();
    renderGrid();
  });
});

opacityInput.addEventListener("input", () => {
  state.opacity = Number(opacityInput.value);
  opacityOut.textContent = `${state.opacity}%`;
  document.querySelectorAll<HTMLElement>(".card .compare-overlay").forEach((el) => {
    el.style.setProperty("--overlay-opacity", String(state.opacity / 100));
  });
});

diffInput.addEventListener("change", () => {
  state.diff = diffInput.checked;
  document.querySelectorAll<HTMLElement>(".card .compare-overlay").forEach((el) => {
    el.classList.toggle("diff", state.diff);
  });
});

interactiveInput.addEventListener("change", () => {
  state.interactive = interactiveInput.checked;
  btnReplayAll.hidden = !state.interactive;
  renderGrid();
  if (state.inspectorIdx !== null) renderInspectorStage();
});

const triggerReplay = () => {
  state.replayKey += 1;
  rerenderGridInteractive();
  if (state.inspectorIdx !== null) renderInspectorStage(true);
};

btnReplayAll.addEventListener("click", triggerReplay);
btnInspReplay.addEventListener("click", triggerReplay);

mathSelect.addEventListener("change", async () => {
  const engine = mathSelect.value as MathEngine;
  showBanner(engine === "builtin" ? null : `${engine.toUpperCase()} 수식 엔진 불러오는 중…`);
  try {
    state.mathRenderer = await resolveMathEngine(engine);
    state.mathEngine = engine;
    showBanner(null);
    renderGrid();
    if (state.inspectorIdx !== null) renderInspectorStage();
  } catch (err) {
    mathSelect.value = state.mathEngine;
    showBanner(err instanceof Error ? err.message : String(err), true);
  }
});

document.addEventListener("keydown", (e) => {
  const tag = (e.target as HTMLElement | null)?.tagName;
  const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

  if (e.key === "Escape" && state.inspectorIdx !== null) {
    closeInspector();
    return;
  }
  if (typing) return;

  if (e.key === "/") {
    e.preventDefault();
    searchInput.focus();
  } else if (state.inspectorIdx !== null) {
    if (e.key === "ArrowLeft" && state.inspectorIdx > 0) openInspector(state.inspectorIdx - 1);
    else if (e.key === "ArrowRight" && state.inspectorIdx + 1 < state.filtered.length) openInspector(state.inspectorIdx + 1);
  } else if (e.key === "r" || e.key === "R") {
    if (state.interactive) triggerReplay();
  } else if (e.key === "1" || e.key === "2" || e.key === "3") {
    state.mode = e.key === "1" ? "side" : e.key === "2" ? "overlay" : "split";
    updateModeUI();
    renderGrid();
  }
});

// ---------------------------------------------------------------------------
// Catalog Bootstrap & HMR Sync
// ---------------------------------------------------------------------------

function populateFilterOptions(items: CatalogItem[]) {
  const subjects = [...new Set(items.map((i) => i.subject))].sort((a, b) => a.localeCompare(b, "ko"));
  const types = [...new Set(items.map((i) => i.chartType))].sort();

  const curSubject = subjectSelect.value;
  subjectSelect.innerHTML = `<option value="all">전체 (${subjects.length})</option>` + subjects.map((s) => `<option value="${escAttr(s)}">${escAttr(s)}</option>`).join("");
  if (subjects.includes(curSubject)) subjectSelect.value = curSubject;

  const curType = typeSelect.value;
  typeSelect.innerHTML = `<option value="all">전체 (${types.length})</option>` + types.map((t) => `<option value="${escAttr(t)}">${escAttr(t)}</option>`).join("");
  if (types.includes(curType)) typeSelect.value = curType;
}

async function loadCatalog() {
  showBanner("도판 카탈로그 불러오는 중…");
  try {
    const resp = await fetch("/@kice-dev/catalog.json");
    if (!resp.ok) throw new Error(`카탈로그 요청 실패 (${resp.status})`);
    const data = (await resp.json()) as ServerCatalog;

    const fixtureItems: CatalogItem[] = ALL_TYPE_FIXTURES.map((f) => {
      const ref = data.refIndex[f.sourceId.toLowerCase()];
      return {
        id: f.id,
        key: `fixtures/${f.id}`,
        group: "fixtures",
        title: `${f.title} (${f.sourceId})`,
        chartType: f.spec.type,
        year: f.sourceId.slice(0, 4),
        exam: f.sourceId.split("-")[1] ?? null,
        subject: f.subject,
        categoryFolder: ref?.folder ?? f.title,
        specPath: null,
        editable: false,
        spec: f.spec,
        reference: ref
          ? {
              url: ref.url,
              width: ref.width,
              height: ref.height,
              crop: null,
              fileName: ref.fileName,
            }
          : null,
      };
    });

    state.items = [...data.items, ...fixtureItems];
    populateFilterOptions(state.items);
    updateModeUI();
    showBanner(null);
    applyFilters();
  } catch (err) {
    showBanner(err instanceof Error ? err.message : String(err), true);
  }
}

if (import.meta.hot) {
  import.meta.hot.on("kice-catalog-updated", () => {
    void loadCatalog();
  });
}

void loadCatalog();
