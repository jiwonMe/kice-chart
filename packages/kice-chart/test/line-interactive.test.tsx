import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { act, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  animatedDashArray,
  compileSeriesGeometry,
  computeKiceLineLayout,
  kicePrintTheme,
  renderKiceSvg,
  resolveSeriesPoints,
  sampleSeriesAtDataX,
  validateKiceSpec,
  type KiceChartSpec,
  type KiceLineSpec,
} from "../src/index";
import { KiceChart, KiceLineChart, type KiceChartEvent } from "../src/react";

const HTML = "http://www.w3.org/1999/xhtml";
const lineExamplesRoot = resolve(__dirname, "../../../examples/kice-line");
const piecewiseDir = join(lineExamplesRoot, "piecewise");
const stepDir = join(lineExamplesRoot, "step");
const tsDir = join(lineExamplesRoot, "timeseries");
const fnDir = join(lineExamplesRoot, "function");
const waveDir = join(lineExamplesRoot, "wave");
const vertDir = join(lineExamplesRoot, "vertical");
const loadLineSpec = (file: string, dir = piecewiseDir) => JSON.parse(readFileSync(join(dir, file), "utf8")) as KiceChartSpec;

class FakeNode {
  childNodes: FakeNode[] = [];
  parentNode: FakeNode | null = null;
  nodeValue: string | null = null;
  attrs = new Map<string, string>();
  style: Record<string, unknown> = {
    setProperty(k: string, v: string) {
      this[k] = v;
    },
    removeProperty(k: string) {
      delete this[k];
    },
  };
  constructor(
    public nodeType: number,
    public nodeName: string,
    public ownerDocument: FakeNode | null,
    public namespaceURI: string | null = HTML,
  ) {}
  get tagName() {
    return this.nodeName.toUpperCase();
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get lastChild() {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  get nextSibling() {
    const s = this.parentNode?.childNodes ?? [];
    return s[s.indexOf(this) + 1] ?? null;
  }
  get parentElement(): FakeNode | null {
    return this.parentNode?.nodeType === 1 ? this.parentNode : null;
  }
  get id() {
    return this.attrs.get("id") ?? "";
  }
  set id(v: string) {
    this.attrs.set("id", v);
  }
  get textContent(): string {
    return this.nodeType === 3 ? (this.nodeValue ?? "") : this.childNodes.map((c) => c.textContent).join("");
  }
  set textContent(v: string) {
    if (this.nodeType === 3) this.nodeValue = v;
    else {
      for (const c of this.childNodes) c.parentNode = null;
      this.childNodes = [];
      if (v) this.appendChild(Object.assign(new FakeNode(3, "#text", this.ownerDocument), { nodeValue: v }));
    }
  }
  set innerHTML(v: string) {
    this.textContent = v;
  }
  appendChild(c: FakeNode) {
    return this.insertBefore(c, null);
  }
  insertBefore(c: FakeNode, ref: FakeNode | null) {
    c.parentNode?.removeChild(c);
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    if (i < 0) this.childNodes.push(c);
    else this.childNodes.splice(i, 0, c);
    c.parentNode = this;
    return c;
  }
  removeChild(c: FakeNode) {
    this.childNodes.splice(this.childNodes.indexOf(c), 1);
    c.parentNode = null;
    return c;
  }
  contains(n: FakeNode | null) {
    for (; n; n = n.parentNode) if (n === this) return true;
    return false;
  }
  setAttribute(k: string, v: unknown) {
    this.attrs.set(k, String(v));
  }
  setAttributeNS(_: string | null, k: string, v: unknown) {
    this.attrs.set(k, String(v));
  }
  getAttribute(k: string) {
    return this.attrs.get(k) ?? null;
  }
  hasAttribute(k: string) {
    return this.attrs.has(k);
  }
  removeAttribute(k: string) {
    this.attrs.delete(k);
  }
  removeAttributeNS(_: string | null, k: string) {
    this.attrs.delete(k);
  }
  addEventListener() {}
  removeEventListener() {}
  getBoundingClientRect() {
    return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
  }
  focus() {}
  blur() {}
}

function findAll(root: FakeNode, pred: (n: FakeNode) => boolean): FakeNode[] {
  const out: FakeNode[] = [];
  const walk = (n: FakeNode) => {
    if (pred(n)) out.push(n);
    for (const c of n.childNodes) walk(c);
  };
  walk(root);
  return out;
}

function getReactProps(node: FakeNode): Record<string, unknown> {
  const key = Object.keys(node).find((k) => k.startsWith("__reactProps$"));
  return key ? ((node as unknown as Record<string, Record<string, unknown>>)[key] ?? {}) : {};
}

const frames: ((t: number) => void)[] = [];

function installDom() {
  const doc = new FakeNode(9, "#document", null) as FakeNode & Record<string, unknown>;
  const mk = (name: string, ns = HTML) => new FakeNode(1, name, doc, ns);
  const win: Record<string, unknown> = {
    document: doc,
    addEventListener() {},
    removeEventListener() {},
    HTMLIFrameElement: class {},
    innerHeight: 900,
    devicePixelRatio: 1,
  };
  const root = doc.appendChild(mk("html"));
  Object.assign(doc, {
    defaultView: win,
    documentElement: root,
    head: root.appendChild(mk("head")),
    body: root.appendChild(mk("body")),
    activeElement: null,
    createElement: (t: string) => mk(t),
    createElementNS: (ns: string, t: string) => mk(t, ns),
    createTextNode: (s: string) => Object.assign(new FakeNode(3, "#text", doc), { nodeValue: s }),
    getElementById: (id: string) => {
      const walk = (n: FakeNode): FakeNode | null =>
        n.attrs.get("id") === id ? n : n.childNodes.reduce<FakeNode | null>((f, c) => f ?? walk(c), null);
      return walk(doc);
    },
  });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("requestAnimationFrame", (fn: (t: number) => void) => frames.push(fn));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  return doc;
}

function flush(ms: number) {
  const t = performance.now() + ms;
  for (let k = 0; k < 6 && frames.length; k++) {
    for (const fn of frames.splice(0)) fn(t);
  }
}

describe("kice-line modular geometry & validation", () => {
  it("compiles mixed linear, sigmoid, jump-dashed, and null gap segments in a single series", () => {
    const pts = resolveSeriesPoints(
      [
        { x: 0, y: 10 },
        { x: 1, y: 10 },
        { x: 2, y: 0, segment: "sigmoid" },
        { x: 2, y: 5, segment: "jump-dashed" },
        { x: 3, y: 5 },
        null,
        { x: 4, y: 2 },
        { x: 5, y: 8 },
      ],
      (x) => x * 100,
      (y) => 200 - y * 10,
    );
    const geom = compileSeriesGeometry(pts, "linear", null);
    expect(geom.runs).toHaveLength(3);
    expect(geom.jumps).toHaveLength(1);
    expect(geom.jumps[0].style).toBe("dashed");
    expect(geom.runs[0].pathD).toContain(" C ");

    // Midpoint sampling across linear and sigmoid segments
    const midLinear = sampleSeriesAtDataX(geom, 4.5, (py) => (200 - py) / 10);
    expect(midLinear?.dataY).toBeCloseTo(5, 3);
    const midSigmoid = sampleSeriesAtDataX(geom, 1.5, (py) => (200 - py) / 10);
    expect(midSigmoid?.dataY).toBeCloseTo(5, 1);
    // Gap at x=3.5 returns null
    expect(sampleSeriesAtDataX(geom, 3.5, (py) => (200 - py) / 10)).toBeNull();
    // Arc offsets increase strictly in declared run -> jump -> run order
    expect(geom.runs[0].startOffset).toBe(0);
    expect(geom.jumps[0].startOffset).toBeCloseTo(geom.runs[0].length, 5);
    expect(geom.runs[1].startOffset).toBeCloseTo(geom.runs[0].length + geom.jumps[0].length, 5);
  });

  it("animatedDashArray reveals solid and dashed lines strictly in path order without crawling", () => {
    // Solid line
    expect(animatedDashArray(undefined, 0, 100)).toBe("0 104");
    expect(animatedDashArray(undefined, 42.5, 100)).toBe("42.5 104");
    expect(animatedDashArray(undefined, 100, 100)).toBeUndefined();

    // Dashed "5 3": stationary dashes appear one by one in path order
    expect(animatedDashArray("5 3", 0, 100)).toBe("0 104");
    expect(animatedDashArray("5 3", 3, 100)).toBe("3 104"); // partial 1st dash
    expect(animatedDashArray("5 3", 6, 100)).toBe("5 104"); // inside 1st gap
    expect(animatedDashArray("5 3", 10, 100)).toBe("5 3 2 104"); // full 1st dash + gap + partial 2nd dash
    expect(animatedDashArray("5 3", 100, 100)).toBe("5 3"); // final exact pattern restored
  });

  it("validates quad/cubic control points and plotRect diagnostics", () => {
    expect(
      validateKiceSpec({
        type: "kice-line",
        plotRect: { x: 10, y: 10, w: -5, h: 100 },
        series: [{ label: "a", points: [{ x: 0, y: 0 }, { x: 1, y: 1, segment: "quad" }] }],
      }).errors.map((e) => e.path),
    ).toEqual(["$.plotRect", "$.series[0].points[1].cp1"]);
  });

  it("clamps gridlines cleanly to gridBounds and aligns crossZero droplines to y=0", () => {
    const spec = loadLineSpec("2027-JUN-physics2-Q11-F02.json") as KiceLineSpec;
    const layout = computeKiceLineLayout(spec);
    expect(layout.xAxisY).toBeGreaterThan(layout.plot.y);
    expect(layout.xAxisY).toBeLessThan(layout.plot.y + layout.plot.h);
    const svg = renderKiceSvg(spec);
    expect(svg).toContain("kc-grid");
    expect(svg).toContain("2");
  });
});

describe("kice-line reference corpora (76 plates across 6 categories)", () => {
  it.each([
    ["piecewise", piecewiseDir, 18],
    ["step", stepDir, 12],
    ["timeseries", tsDir, 14],
    ["function", fnDir, 12],
    ["wave", waveDir, 10],
    ["vertical", vertDir, 10],
  ] as const)("validates and renders every %s reference JSON via static SVG and interactive SSR", (_name, dir, minCount) => {
    const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
    expect(files.length).toBeGreaterThanOrEqual(minCount);
    for (let i = 0; i < files.length; i++) {
      const spec = loadLineSpec(files[i], dir);
      const v = validateKiceSpec(spec);
      expect(v.valid, `${files[i]}: ${JSON.stringify(v.errors)}`).toBe(true);
      const staticSvg = renderKiceSvg(spec, { idPrefix: `st-${i}` });
      expect(staticSvg, files[i]).toContain("<svg");
      const ssr = renderToStaticMarkup(<KiceChart spec={spec} idPrefix={`ssr-${i}`} />);
      expect(ssr, files[i]).toContain("kc-root");
      expect(ssr, files[i]).toContain("kc-lines");
    }
  });

  it("computes step-open before->after jump labels, internal yAxis.crossZero, and dual y2Axis layout", () => {
    // 1. step-open jump transition tooltip (0 -> 3p at t_0)
    const stepSpec = loadLineSpec("2027-CSAT-physics1-Q14-F02.json", stepDir) as KiceLineSpec;
    const stepLayout = computeKiceLineLayout(stepSpec);
    const jumpStop = stepLayout.stops.find((s) => Math.abs(s.dataX - 1) < 1e-6);
    expect(jumpStop?.entries[0].formattedY).toBe("0 → 3p");

    // 2. yAxis.crossZero places Y-axis internally inside plot
    const crossSpec = loadLineSpec("2024-CSAT-physics1-Q17-F04.json", stepDir) as KiceLineSpec;
    const crossSvg = renderKiceSvg(crossSpec);
    expect(crossSvg).toContain("−2");

    // 3. Dual y2Axis + reversed X-axis
    const dualSpec = loadLineSpec("2023-JUN-earth2-Q18-F01.json", tsDir) as KiceLineSpec;
    const dualLayout = computeKiceLineLayout(dualSpec);
    expect(dualLayout.series.map((s) => s.axis)).toEqual(["y", "y2"]);
    expect(dualLayout.stops[0].entries).toHaveLength(2);

    // 4. Parametric wave generates clean quarter-period stops (not 120 noisy stops)
    const waveSpec = loadLineSpec("2023-JUN-physics1-Q10-F01.json", waveDir) as KiceLineSpec;
    const waveLayout = computeKiceLineLayout(waveSpec);
    expect(waveLayout.series[0].geometry.runs[0].points.length).toBeGreaterThan(100);
    expect(waveLayout.stops.length).toBeGreaterThanOrEqual(8);
    expect(waveLayout.stops.length).toBeLessThan(30);

    // 5. Vertical ocean profile auto-enables hoverAxis="y" & dual x2Axis
    const vertDual = loadLineSpec("2023-CSAT-earth1-Q09-F02.json", vertDir) as KiceLineSpec;
    const vertLayout = computeKiceLineLayout(vertDual);
    expect(vertLayout.hoverAxis).toBe("y");
    expect(vertLayout.series.map((s) => s.xAxis)).toEqual(["x", "x2"]);
    expect(vertLayout.stops.some((st) => st.entries.length === 2)).toBe(true);
  });
});

describe("kice-line browser animation & interaction", () => {
  let doc: FakeNode & Record<string, unknown>;
  let createRoot: typeof import("react-dom/client").createRoot;
  let DynKiceLineChart: typeof KiceLineChart;

  beforeAll(async () => {
    doc = installDom();
    vi.resetModules();
    const [client, reactMod] = await Promise.all([import("react-dom/client"), import("../src/react")]);
    createRoot = client.createRoot;
    DynKiceLineChart = reactMod.KiceLineChart;
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  const mount = async (el: ReactNode) => {
    const container = (doc.body as FakeNode).appendChild(new FakeNode(1, "div", doc));
    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => {
      root.render(el);
    });
    return {
      container,
      rerender: async (next: ReactNode) => {
        await act(async () => {
          root.render(next);
        });
      },
      unmount: async () => {
        await act(async () => {
          root.unmount();
        });
      },
    };
  };

  it("traces solid and dashed lines sequentially in declared SVG point order via dasharray and replays on replayKey", async () => {
    frames.length = 0;
    const spec = loadLineSpec("2024-CSAT-physics2-Q20-F02.json") as KiceLineSpec;
    const m = await mount(<DynKiceLineChart spec={spec} animateOnView={false} />);
    expect(frames.length).toBeGreaterThan(0);

    const linePaths = () => findAll(findAll(m.container, (n) => n.attrs.get("class") === "kc-lines")[0], (n) => n.tagName === "PATH");
    const jumpLines = () => findAll(findAll(m.container, (n) => n.attrs.get("class") === "kc-lines")[0], (n) => n.tagName === "LINE");

    // No clipPath hack — uses progressive path-order dasharray
    expect(findAll(m.container, (n) => n.tagName === "CLIPPATH")).toHaveLength(0);
    // At progress=0 before frames flush, nothing drawn yet
    expect(linePaths()).toHaveLength(0);
    expect(jumpLines()).toHaveLength(0);

    // Early entrance (60ms): ONLY run 0 is partially drawn; jump 0 and run 1 have not started yet
    await act(async () => flush(60));
    const earlyPaths = linePaths();
    expect(earlyPaths.length).toBe(1);
    expect(earlyPaths[0].attrs.get("stroke-dasharray")).toBeTruthy();
    expect(jumpLines()).toHaveLength(0);

    // Mid-entrance (260ms): run 0 finished, jump 0 drawn, run 1 now drawing with progressive dasharray
    await act(async () => flush(260));
    const midPaths = linePaths();
    expect(midPaths.length).toBeGreaterThanOrEqual(2);
    expect(jumpLines()).toHaveLength(1);
    expect(midPaths.some((p) => Boolean(p.attrs.get("stroke-dasharray")))).toBe(true);

    // End of entrance: all runs + jump drawn and final dash patterns restored
    await act(async () => flush(6000));
    const endPaths = linePaths();
    expect(endPaths.length).toBe(3); // V_x run0, V_x run1, V_y
    expect(endPaths[0].attrs.get("stroke-dasharray")).toBeUndefined(); // solid V_x
    expect(endPaths[2].attrs.get("stroke-dasharray")).toBe("5 3"); // dashed V_y
    expect(jumpLines()).toHaveLength(1);

    // Replay restarts from progress=0
    frames.length = 0;
    await m.rerender(<DynKiceLineChart spec={spec} animateOnView={false} replayKey={1} />);
    expect(frames.length).toBeGreaterThan(0);
    expect(linePaths()).toHaveLength(0);
    await m.unmount();
  });

  it("shows gliding crosshair, active dots, symbolic KICE-font tooltip, legend hover, and keyboard nav", async () => {
    const spec = loadLineSpec("2024-CSAT-physics2-Q20-F02.json") as KiceLineSpec;
    const hovered: (KiceChartEvent | null)[] = [];
    const clicked: KiceChartEvent[] = [];

    const m = await mount(
      <DynKiceLineChart
        spec={spec}
        animate={false}
        onHover={(e) => hovered.push(e)}
        onClick={(e) => clicked.push(e)}
      />,
    );

    const hits = findAll(m.container, (n) => n.attrs.get("class") === "kc-line-hit");
    expect(hits.length).toBeGreaterThanOrEqual(3);

    // Hover stop at x = 1 (symbolic label *t*_0)
    await act(async () => {
      (getReactProps(hits[1]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });

    expect(findAll(m.container, (n) => n.attrs.get("class") === "kc-guide")).toHaveLength(1);
    expect(findAll(m.container, (n) => n.attrs.get("class") === "kc-line-active-dots")).toHaveLength(1);

    const tip = findAll(m.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(tip).toBeDefined();
    expect(tip.style.fontFamily).toBe(kicePrintTheme.hangulSerifFont);
    // *t*_0 renders as true Unicode Mathematical Italic 𝑡 + subscript 0 in the tooltip,
    // while KiceChartEvent.label keeps plain accessible text "t0"
    expect(tip.textContent).toContain("𝑡0");
    expect(tip.textContent).toContain("0.33");
    expect(hovered[hovered.length - 1]?.label).toBe("t0");

    // Legend hover dims non-hovered series
    const legendItems = findAll(m.container, (n) => n.attrs.get("class") === "kc-legend-item");
    expect(legendItems).toHaveLength(2);
    await act(async () => {
      (getReactProps(legendItems[0]).onPointerEnter as (() => void))();
    });
    expect(legendItems[1].attrs.get("opacity")).toBe("0.42");

    // Keyboard navigation & Enter click
    const rootDiv = findAll(m.container, (n) => (n.attrs.get("class") ?? "").includes("kc-root"))[0];
    const sendKey = async (key: string) => {
      let prevented = false;
      const onKeyDown = getReactProps(rootDiv).onKeyDown as (e: Record<string, unknown>) => void;
      await act(async () => {
        onKeyDown({
          key,
          target: rootDiv,
          currentTarget: rootDiv,
          preventDefault() {
            prevented = true;
          },
        });
      });
      return prevented;
    };

    expect(await sendKey("ArrowRight")).toBe(true);
    expect(await sendKey("Enter")).toBe(true);
    expect(clicked).toHaveLength(1);
    expect(await sendKey("Escape")).toBe(true);

    // Dynamic update removing one series exits safely
    const singleSeries: KiceLineSpec = { ...spec, series: [spec.series[0]] };
    await m.rerender(<DynKiceLineChart spec={singleSeries} animateOnView={false} />);
    await act(async () => flush(150));
    await act(async () => flush(6000));

    await m.unmount();
  });

  it("reveals vertex markers progressively along declared path order on multi-series time-series charts", async () => {
    frames.length = 0;
    const tsSpec = loadLineSpec("2024-CSAT-hangukji-Q10-F01.json", tsDir) as KiceLineSpec;
    const m = await mount(<DynKiceLineChart spec={tsSpec} animateOnView={false} />);
    const linesG = () => findAll(m.container, (n) => n.attrs.get("class") === "kc-lines")[0];
    const markerShapes = () =>
      findAll(linesG(), (n) => n.tagName === "CIRCLE" || n.tagName === "RECT" || (n.tagName === "PATH" && n.attrs.get("fill") !== "none"));

    // Before entrance begins, no vertex markers are drawn
    expect(markerShapes()).toHaveLength(0);

    // Mid-entrance: some markers have appeared as the pen reaches them, fewer than total 20
    await act(async () => flush(140));
    const midCount = markerShapes().length;
    expect(midCount).toBeGreaterThan(0);
    expect(midCount).toBeLessThan(20);

    // End of entrance: all 4 series x 5 years = 20 markers drawn
    await act(async () => flush(6000));
    expect(markerShapes()).toHaveLength(20);
    await m.unmount();
  });

  it("uses a horizontal depth crosshair (translateY) when hovering a vertical ocean profile", async () => {
    const vertSpec = loadLineSpec("2023-JUN-earth1-Q05-F02.json", vertDir) as KiceLineSpec;
    const m = await mount(<DynKiceLineChart spec={vertSpec} animate={false} />);
    const hits = findAll(m.container, (n) => n.attrs.get("class") === "kc-line-hit");
    expect(hits.length).toBeGreaterThan(2);

    await act(async () => {
      (getReactProps(hits[2]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });

    const guide = findAll(m.container, (n) => n.attrs.get("class") === "kc-guide")[0];
    expect(guide).toBeDefined();
    expect(String(guide.style.transform ?? "")).toContain("translateY(");
    const tip = findAll(m.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(tip).toBeDefined();
    expect(tip.textContent).toContain("A");
    expect(tip.textContent).toContain("B");
    await m.unmount();
  });
});
