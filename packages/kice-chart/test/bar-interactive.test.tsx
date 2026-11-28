import { readdirSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { act, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  KiceBarChart,
  KiceChart,
  KiceComboChart,
  KicePyramidChart,
  MotionEngine,
  resample,
  type KiceChartEvent,
} from "../src/react";
import { kicePrintTheme, type KiceBarSpec, type KiceChartSpec, type KiceComboSpec, type KicePanelSpec, type KicePyramidSpec } from "../src/index";
import { chemPhBarFixture, climateDiffFixture, cropStackedBarFixture, populationPyramidFixture } from "./fixtures";
import { phaseDiagramFixture } from "./fixtures-phase2";

const chemBar = chemPhBarFixture as KiceBarSpec;
const cropBar = cropStackedBarFixture as KiceBarSpec;
const popPyramid = populationPyramidFixture as KicePyramidSpec;
const climateCombo = climateDiffFixture as KiceComboSpec;

const HTML = "http://www.w3.org/1999/xhtml";

type Listener = (ev: unknown) => void;

class FakeNode {
  childNodes: FakeNode[] = [];
  parentNode: FakeNode | null = null;
  nodeValue: string | null = null;
  attrs = new Map<string, string>();
  listeners = new Map<string, Set<Listener>>();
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
  addEventListener(type: string, fn: Listener) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }
  removeEventListener(type: string, fn: Listener) {
    this.listeners.get(type)?.delete(fn);
  }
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

describe("kice-chart MotionEngine", () => {
  const mk = (to: number[], from?: number[]) => [{ key: "a", to, from, data: null }];

  it("critically damped spring converges to target without overshoot", () => {
    const e = new MotionEngine<null>();
    e.configure("spring", 750);
    e.hold(mk([100], [0]));
    e.start(0);
    let prev = 0;
    for (let t = 16; t <= 1100; t += 16) {
      e.step(t);
      const v = e.get("a")![0];
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
      expect(v).toBeLessThanOrEqual(100 + 1e-9);
      prev = v;
    }
    expect(e.get("a")![0]).toBe(100);
    expect(e.animating).toBe(false);
  });

  it("handles delay, enter, exit tracks and resample", () => {
    const e = new MotionEngine<string>();
    e.configure("easeOut", 100);
    e.hold([
      { key: "a", to: [10], from: [0], data: "a" },
      { key: "b", to: [20], from: [0], delay: 100, data: "b" },
    ]);
    e.start(0);
    e.step(50);
    expect(e.get("b")![0]).toBe(0);
    e.step(300);
    e.update(
      [
        { key: "b", to: [40], data: "b" },
        { key: "c", to: [50], enter: [0], data: "c" },
      ],
      300,
    );
    expect(e.items().find((i) => i.key === "a")?.exiting).toBe(true);
    e.step(600);
    expect(e.get("a")).toBeUndefined();
    expect(e.get("c")![0]).toBe(50);
    expect(resample([0, 10], 3)).toEqual([0, 5, 10]);
  });
});

describe("kice-chart/react SSR rendering", () => {
  it("renders interactive kice-bar with patterns, bars, and accessible table", () => {
    const html = renderToStaticMarkup(<KiceChart spec={cropStackedBarFixture} idPrefix="ssr-bar" />);
    expect(html).toContain('class="kc-root"');
    expect(html).toContain('role="group"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain("<pattern");
    expect(html).toContain("ssr-bar-pat-hatch-45");
    expect(html).toContain('class="kc-bars"');
    expect(html).toContain('class="kc-mark"');
    expect(html).toContain('class="kc-sr"');
    expect(html).toContain("<table>");
    expect(html).toContain("경북");
  });

  it("renders interactive kice-pyramid, kice-combo, and kice-panel with bar children", () => {
    const pyrHtml = renderToStaticMarkup(<KiceChart spec={populationPyramidFixture} idPrefix="ssr-pyr" />);
    expect(pyrHtml).toContain('class="kc-pyramid-panel"');
    expect(pyrHtml).toContain('class="kc-mark"');

    const comboHtml = renderToStaticMarkup(<KiceChart spec={climateDiffFixture} idPrefix="ssr-combo" />);
    expect(comboHtml).toContain('class="kc-bars"');
    expect(comboHtml).toContain('class="kc-lines"');
    expect(comboHtml).toContain('class="kc-mark"');

    const panelSpec: KicePanelSpec = {
      type: "kice-panel",
      columns: 2,
      panels: [chemBar, cropBar],
    };
    const panelHtml = renderToStaticMarkup(<KiceChart spec={panelSpec} idPrefix="ssr-panel" />);
    expect(panelHtml).toContain("kc-panel");
    expect(panelHtml).toContain("ssr-panel-p0");
    expect(panelHtml).toContain("ssr-panel-p1");
  });

  it("falls back to static SVG for non-interactive chart types", () => {
    const html = renderToStaticMarkup(<KiceChart spec={phaseDiagramFixture} idPrefix="ssr-phase" />);
    expect(html).toContain("<svg");
    expect(html).not.toContain('class="kc-root"');
  });

  it("renders every real KICE bar-family example JSON in examples/kice-bar without errors", () => {
    const rootDir = resolve(__dirname, "../../../examples/kice-bar");
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(full));
        else if (extname(entry.name) === ".json") out.push(full);
      }
      return out;
    };
    const files = walk(rootDir);
    let renderedCount = 0;
    for (const file of files) {
      const parsed = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      if (typeof parsed.type !== "string" || !parsed.type.startsWith("kice-")) continue;
      const html = renderToStaticMarkup(<KiceChart spec={parsed as unknown as KiceChartSpec} idPrefix={`ex-${renderedCount}`} />);
      expect(html, file).toContain("<svg");
      if (parsed.type === "kice-bar" || parsed.type === "kice-pyramid" || parsed.type === "kice-combo" || parsed.type === "kice-panel") {
        expect(html, file).toContain("kc-root");
      }
      renderedCount++;
    }
    expect(renderedCount).toBeGreaterThan(150);
  });
});

describe("kice-chart/react browser animation & interaction", () => {
  let doc: FakeNode & Record<string, unknown>;
  let createRoot: typeof import("react-dom/client").createRoot;
  let DynKiceChart: typeof KiceChart;
  let DynKiceBarChart: typeof KiceBarChart;
  let DynKicePyramidChart: typeof KicePyramidChart;
  let DynKiceComboChart: typeof KiceComboChart;

  beforeAll(async () => {
    doc = installDom();
    vi.resetModules();
    const [client, reactMod] = await Promise.all([import("react-dom/client"), import("../src/react")]);
    createRoot = client.createRoot;
    DynKiceChart = reactMod.KiceChart;
    DynKiceBarChart = reactMod.KiceBarChart;
    DynKicePyramidChart = reactMod.KicePyramidChart;
    DynKiceComboChart = reactMod.KiceComboChart;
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

  it("animates bars from baseline on entrance and replays on replayKey change", async () => {
    frames.length = 0;
    const spec: KiceBarSpec = {
      type: "kice-bar",
      categories: ["A", "B", "C"],
      series: [{ label: "값", values: [20, 60, 100] }],
      yAxis: { domain: [0, 100] },
      legend: { position: "none" },
    };
    const m = await mount(<DynKiceBarChart spec={spec} animateOnView={false} />);
    expect(frames.length).toBeGreaterThan(0);

    // Before frames advance, bars are at baseline (no positive-height bar rects yet)
    const barsGroup = () => findAll(m.container, (n) => n.attrs.get("class") === "kc-bars")[0];
    const paintedBarHeights = () =>
      findAll(barsGroup(), (n) => n.tagName === "RECT" && n.attrs.get("fill") !== "transparent").map((r) => Number(r.attrs.get("height")));

    expect(paintedBarHeights()).toEqual([]);

    // Mid-animation: bars have partially grown
    await act(async () => {
      flush(220);
    });
    const midHeights = paintedBarHeights();
    expect(midHeights.length).toBeGreaterThan(0);

    // End of animation: all 3 bars reach target heights in ascending order
    await act(async () => {
      flush(5000);
    });
    const endHeights = paintedBarHeights();
    expect(endHeights).toHaveLength(3);
    expect(endHeights[0]).toBeLessThan(endHeights[1]);
    expect(endHeights[1]).toBeLessThan(endHeights[2]);

    // Replay resets bars to baseline and requests new animation frames
    frames.length = 0;
    await m.rerender(<DynKiceBarChart spec={spec} animateOnView={false} replayKey={1} />);
    expect(frames.length).toBeGreaterThan(0);
    expect(paintedBarHeights()).toEqual([]);
    await act(async () => {
      flush(5000);
    });
    expect(paintedBarHeights()).toEqual(endHeights);

    await m.unmount();
  });

  it("snaps immediately without requesting animation frames when animate={false} or reducedMotion={true}", async () => {
    frames.length = 0;
    const m1 = await mount(<DynKiceBarChart spec={chemBar} animate={false} />);
    expect(frames.length).toBe(0);
    const rects1 = findAll(m1.container, (n) => n.tagName === "RECT" && n.attrs.get("fill") !== "transparent");
    expect(rects1.length).toBeGreaterThan(1);
    await m1.unmount();

    frames.length = 0;
    const m2 = await mount(<DynKiceBarChart spec={chemBar} reducedMotion={true} />);
    expect(frames.length).toBe(0);
    const rootDiv = findAll(m2.container, (n) => (n.attrs.get("class") ?? "").includes("kc-root"))[0];
    expect(rootDiv.attrs.get("class")).toContain("kc-still");
    await m2.unmount();
  });

  it("supports hover dimming, gliding tooltip with KICE swatches, legend hover, and onHover/onClick callbacks", async () => {
    const hovered: (KiceChartEvent | null)[] = [];
    const clicked: KiceChartEvent[] = [];
    const m = await mount(
      <DynKiceBarChart
        spec={cropBar}
        animate={false}
        onHover={(e) => hovered.push(e)}
        onClick={(e) => clicked.push(e)}
      />,
    );

    const barsGroup = findAll(m.container, (n) => n.attrs.get("class") === "kc-bars")[0];
    const marks = findAll(barsGroup, (n) => n.attrs.get("class") === "kc-mark");
    expect(marks.length).toBeGreaterThan(3);

    // Initially no tooltip
    expect(findAll(m.container, (n) => n.attrs.get("class") === "kc-tip")).toHaveLength(0);

    // Hover first bar (경북 · 벼)
    await act(async () => {
      (getReactProps(marks[0]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });

    const tip = findAll(m.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(tip).toBeDefined();
    expect(tip.textContent).toContain("경북");
    expect(tip.textContent).toContain("벼");
    expect(tip.textContent).toContain("97");
    // Tooltip renders inline SVG swatches
    expect(findAll(tip, (n) => n.tagName === "SVG").length).toBeGreaterThan(0);

    // Other categories dim to 0.38 while active category stays at 1
    const opacities = marks.map((mk) => mk.attrs.get("opacity"));
    expect(opacities).toContain("1");
    expect(opacities).toContain("0.38");

    // Click triggers onClick
    await act(async () => {
      (getReactProps(marks[0]).onClick as (() => void))();
    });
    expect(clicked).toHaveLength(1);
    expect(clicked[0].category).toBe("경북");
    expect(hovered[hovered.length - 1]?.category).toBe("경북");

    // Legend hover highlights one series and dims other legend items
    const legendItems = findAll(m.container, (n) => n.attrs.get("class") === "kc-legend-item");
    expect(legendItems.length).toBe(4);
    await act(async () => {
      (getReactProps(legendItems[2]).onPointerEnter as (() => void))();
    });
    expect(legendItems[0].attrs.get("opacity")).toBe("0.42");
    expect(legendItems[2].attrs.get("opacity")).toBe("1");

    // Pointer leave clears hover & tooltip
    const rootDiv = findAll(m.container, (n) => (n.attrs.get("class") ?? "").includes("kc-root"))[0];
    await act(async () => {
      (getReactProps(rootDiv).onPointerLeave as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });
    expect(findAll(m.container, (n) => n.attrs.get("class") === "kc-tip")).toHaveLength(0);

    await m.unmount();
  });

  it("supports keyboard navigation, Enter/Space click, Escape handling, and live announcements", async () => {
    const clicked: KiceChartEvent[] = [];
    const m = await mount(<DynKiceBarChart spec={chemBar} animate={false} onClick={(e) => clicked.push(e)} />);
    const rootDiv = findAll(m.container, (n) => (n.attrs.get("class") ?? "").includes("kc-root"))[0];

    const sendKey = async (key: string) => {
      let prevented = false;
      const onKeyDown = getReactProps(rootDiv).onKeyDown as (e: Record<string, unknown>) => void;
      const ev = {
        key,
        target: rootDiv,
        currentTarget: rootDiv,
        preventDefault() {
          prevented = true;
        },
      };
      await act(async () => {
        onKeyDown(ev);
      });
      return prevented;
    };

    // Escape when nothing selected does not swallow the key
    expect(await sendKey("Escape")).toBe(false);

    // ArrowRight selects first bar and announces via live region
    expect(await sendKey("ArrowRight")).toBe(true);
    const liveSpan = findAll(m.container, (n) => n.tagName === "SPAN" && n.attrs.get("aria-live") === "polite")[0];
    expect(liveSpan.textContent).toContain("(1/");

    // End jumps to last bar
    expect(await sendKey("End")).toBe(true);
    expect(liveSpan.textContent).toContain("/3)");

    // Enter activates onClick
    expect(await sendKey("Enter")).toBe(true);
    expect(clicked).toHaveLength(1);
    expect(clicked[0].index).toBe(2);

    // Escape clears selection
    expect(await sendKey("Escape")).toBe(true);
    expect(liveSpan.textContent).toBe("");

    await m.unmount();
  });

  it("supports custom tooltip renderer and tooltip={false}", async () => {
    const m1 = await mount(
      <DynKiceBarChart
        spec={chemBar}
        animate={false}
        tooltip={(ev) => <span data-testid="custom">{`CUSTOM:${ev.label}=${ev.value}`}</span>}
      />,
    );
    const marks1 = findAll(m1.container, (n) => n.attrs.get("class") === "kc-mark");
    await act(async () => {
      (getReactProps(marks1[0]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });
    const tip1 = findAll(m1.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(tip1.textContent).toContain("CUSTOM:");
    await m1.unmount();

    const m2 = await mount(<DynKiceBarChart spec={chemBar} animate={false} tooltip={false} />);
    const marks2 = findAll(m2.container, (n) => n.attrs.get("class") === "kc-mark");
    await act(async () => {
      (getReactProps(marks2[0]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });
    expect(findAll(m2.container, (n) => n.attrs.get("class") === "kc-tip")).toHaveLength(0);
    await m2.unmount();
  });

  it("handles data updates and exiting tracks safely across bar, pyramid, and combo charts", async () => {
    // 1. kice-bar: percent stacked with connectors -> subset -> empty -> full
    const percentBar: KiceBarSpec = {
      type: "kice-bar",
      layout: "percent",
      stackConnectors: true,
      showValues: true,
      categories: ["A", "B", "C"],
      series: [
        { label: "S1", values: [25, 40, 60] },
        { label: "S2", values: [75, 60, 40] },
      ],
    };
    const barM = await mount(<DynKiceChart spec={percentBar} animateOnView={false} />);
    await act(async () => flush(5000));
    await barM.rerender(
      <DynKiceChart
        spec={{
          ...percentBar,
          categories: ["A", "B"],
          series: [
            { label: "S1", values: [50, 30] },
            { label: "S2", values: [50, 70] },
          ],
        }}
        animateOnView={false}
      />,
    );
    await act(async () => flush(150));
    await act(async () => flush(5000));
    await barM.rerender(<DynKiceChart spec={{ ...percentBar, categories: [], series: [{ label: "S1", values: [] }] }} animateOnView={false} />);
    await act(async () => flush(150));
    await act(async () => flush(5000));
    await barM.rerender(<DynKiceChart spec={percentBar} animateOnView={false} />);
    await act(async () => flush(5000));
    await barM.unmount();

    // 2. kice-pyramid: full -> trimmed -> categorical
    const catPyr: KicePyramidSpec = {
      type: "kice-pyramid",
      layout: "categorical",
      leftLabel: "A",
      rightLabel: "B",
      valueSuffix: "%",
      rows: [
        { label: "항목1", left: 30, right: 20 },
        { label: "항목2", left: 50, right: 40 },
      ],
    };
    const pyrM = await mount(<DynKicePyramidChart spec={popPyramid} animateOnView={false} />);
    await act(async () => flush(5000));
    await pyrM.rerender(<DynKicePyramidChart spec={catPyr} animateOnView={false} />);
    await act(async () => flush(150));
    await act(async () => flush(5000));
    // Hover on a categorical pyramid bar displays both sides
    const pyrMarks = findAll(pyrM.container, (n) => n.attrs.get("class") === "kc-mark");
    await act(async () => {
      (getReactProps(pyrMarks[0]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });
    const pyrTip = findAll(pyrM.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(pyrTip.textContent).toContain("항목1");
    expect(pyrTip.textContent).toContain("30%");
    expect(pyrTip.textContent).toContain("20%");
    await pyrM.unmount();

    // 3. kice-combo: full -> subset -> full + hover on both bar and line point
    const comboSmall: KiceComboSpec = {
      ...climateCombo,
      categories: climateCombo.categories.slice(0, 3),
      bars: climateCombo.bars.map((b) => ({ ...b, values: b.values.slice(0, 3) })),
      lines: climateCombo.lines.map((l) => ({ ...l, values: l.values.slice(0, 3) })),
    };
    const comboM = await mount(<DynKiceComboChart spec={climateCombo} animateOnView={false} />);
    await act(async () => flush(5000));
    await comboM.rerender(<DynKiceComboChart spec={comboSmall} animateOnView={false} />);
    await act(async () => flush(150));
    await act(async () => flush(5000));
    const comboLineMarks = findAll(
      findAll(comboM.container, (n) => n.attrs.get("class") === "kc-lines")[0],
      (n) => n.attrs.get("class") === "kc-mark" && Boolean(getReactProps(n).onPointerEnter),
    );
    expect(comboLineMarks.length).toBeGreaterThan(0);
    await act(async () => {
      (getReactProps(comboLineMarks[0]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });
    const comboTip = findAll(comboM.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(comboTip).toBeDefined();
    expect(comboTip.textContent).toContain("강수량");
    expect(comboTip.textContent).toContain("기온");
    await comboM.unmount();
  });

  it("renders tooltip typography with the exact same KICE SVG script-routing and inline-math rules", async () => {
    const richSpec: KiceBarSpec = {
      type: "kice-bar",
      categories: ["(가) ㉠ *a*"],
      series: [{ label: "H_2O Ⅰ", values: [12.5] }],
      yAxis: { domain: [0, 20], unit: "(10^{-2})" },
      legend: { position: "top-right", voice: "gothic" },
    };
    const m = await mount(<DynKiceBarChart spec={richSpec} animate={false} />);
    const marks = findAll(m.container, (n) => n.attrs.get("class") === "kc-mark");
    await act(async () => {
      (getReactProps(marks[0]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });

    const tip = findAll(m.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(tip).toBeDefined();
    // Root anchor matches SVG richText (SM중명조)
    expect(tip.style.fontFamily).toBe(kicePrintTheme.hangulSerifFont);

    const spans = findAll(tip, (n) => n.tagName === "SPAN");
    // Numerals route to Latin Modern Math with -0.03em letter-spacing
    const numSpan = spans.find((s) => s.textContent.trim() === "12.5 10");
    expect(numSpan?.style.fontFamily).toBe(kicePrintTheme.mathFontFamily);
    expect(numSpan?.style.letterSpacing).toBe(kicePrintTheme.mathLetterSpacing);

    // Circled symbol (㉠) & Roman numeral (Ⅰ) stay in hangulSerifFont even inside gothic legend label
    const circledSpan = spans.find((s) => s.textContent === "㉠");
    expect(circledSpan?.style.fontFamily).toBe(kicePrintTheme.hangulSerifFont);
    const romanSpan = spans.find((s) => s.textContent === "Ⅰ");
    expect(romanSpan?.style.fontFamily).toBe(kicePrintTheme.hangulSerifFont);

    // Inline math *a*, H_2O subscript, and 10^{-2} superscript render with italic & vertical-align
    const italicSpan = spans.find((s) => s.textContent === "a");
    expect(italicSpan?.style.fontStyle).toBe("italic");
    const subSpan = spans.find((s) => s.textContent === "2" && s.style.verticalAlign === "-0.24em");
    expect(subSpan).toBeDefined();
    const supSpan = spans.find((s) => s.textContent === "-2" && s.style.verticalAlign === "0.34em");
    expect(supSpan).toBeDefined();

    await m.unmount();
  });
});
