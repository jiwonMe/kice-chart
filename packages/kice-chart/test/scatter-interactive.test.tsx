import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { act, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  compileScatterTrajectory,
  computeKiceScatterLayout,
  kicePrintTheme,
  renderKiceSvg,
  validateKiceSpec,
  type KiceChartSpec,
  type KiceScatterSpec,
} from "../src/index";
import { KiceChart, KiceScatterChart, type KiceChartEvent } from "../src/react";
import { climateBubbleFixture } from "./fixtures";
import { pvCycleFixture } from "./fixtures-phase3";

const HTML = "http://www.w3.org/1999/xhtml";
const scatterDir = resolve(__dirname, "../../../examples/kice-scatter/points");
const loadScatterSpec = (file: string) => JSON.parse(readFileSync(join(scatterDir, file), "utf8")) as KiceScatterSpec;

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

describe("kice-scatter modular layout, trajectories & validation", () => {
  it("compiles closed curved trajectories with exact midpoint arrows and cumulative arc offsets", () => {
    const traj = compileScatterTrajectory(
      [
        { pt: { x: 0, y: 0, curveBulge: 14 }, px: 0, py: 0 },
        { pt: { x: 1, y: 0 }, px: 100, py: 0 },
        { pt: { x: 1, y: 1 }, px: 100, py: 100 },
      ],
      { closed: true, arrows: true },
    );
    expect(traj.pieces).toHaveLength(6); // 3 segments x 2 midpoint-split halves
    expect(traj.pieces[0].hasEndArrow).toBe(true);
    expect(traj.pieces[1].hasEndArrow).toBe(false);
    expect(traj.pieces[0].startOffset).toBe(0);
    expect(traj.pieces[1].startOffset).toBeCloseTo(traj.pieces[0].length, 5);
    expect(traj.totalLength).toBeGreaterThan(340);
  });

  it("validates scatter points, bubble size, and plotRect diagnostics", () => {
    expect(
      validateKiceSpec({
        type: "kice-scatter",
        plotRect: { x: 0, y: 0, w: 0, h: 100 },
        series: [{ points: [{ x: 1, y: 2, size: -3 }] }],
      }).errors.map((e) => e.path),
    ).toEqual(["$.plotRect", "$.series[0].points[0].size"]);
  });

  it("separates dense non-interactive star clouds from featured interactive points", () => {
    const hrSpec = loadScatterSpec("2027-CSAT-earth2-Q16-F01.json");
    const layout = computeKiceScatterLayout(hrSpec);
    expect(layout.series[0].points.length).toBeGreaterThan(150);
    expect(layout.interactivePoints).toHaveLength(1);
    expect(layout.interactivePoints[0].label).toBe("S");
  });
});

describe("kice-scatter reference corpus (15 plates)", () => {
  it("validates and renders every reference JSON in examples/kice-scatter/points via static SVG and interactive SSR", () => {
    const files = readdirSync(scatterDir).filter((f) => f.endsWith(".json")).sort();
    expect(files.length).toBeGreaterThanOrEqual(15);
    for (let i = 0; i < files.length; i++) {
      const spec = loadScatterSpec(files[i]);
      const v = validateKiceSpec(spec);
      expect(v.valid, `${files[i]}: ${JSON.stringify(v.errors)}`).toBe(true);
      const svg = renderKiceSvg(spec, { idPrefix: `sc-${i}` });
      expect(svg, files[i]).toContain("<svg");
      const ssr = renderToStaticMarkup(<KiceChart spec={spec as KiceChartSpec} idPrefix={`ssr-sc-${i}`} />);
      expect(ssr, files[i]).toContain("kc-root");
      expect(ssr, files[i]).toContain("kc-points");
    }
  });
});

describe("kice-scatter browser animation & interaction", () => {
  let doc: FakeNode & Record<string, unknown>;
  let createRoot: typeof import("react-dom/client").createRoot;
  let DynKiceScatterChart: typeof KiceScatterChart;

  beforeAll(async () => {
    doc = installDom();
    vi.resetModules();
    const [client, reactMod] = await Promise.all([import("react-dom/client"), import("../src/react")]);
    createRoot = client.createRoot;
    DynKiceScatterChart = reactMod.KiceScatterChart;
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

  it("animates scatter points and closed P-V trajectory sequentially in declared point order and replays on replayKey", async () => {
    frames.length = 0;
    const cycleSpec = pvCycleFixture as KiceScatterSpec;
    const m = await mount(<DynKiceScatterChart spec={cycleSpec} animateOnView={false} />);
    expect(frames.length).toBeGreaterThan(0);

    const pathEls = () => findAll(findAll(m.container, (n) => n.attrs.get("class") === "kc-paths")[0], (n) => n.tagName === "PATH");
    const pointMarks = () => findAll(findAll(m.container, (n) => n.attrs.get("class") === "kc-points")[0], (n) => n.attrs.get("class") === "kc-mark");

    expect(pathEls()).toHaveLength(0);
    expect(pointMarks()).toHaveLength(0);

    // Mid-animation: partial trajectory drawn via dasharray & points popping in
    await act(async () => flush(160));
    expect(pathEls().length).toBeGreaterThan(0);
    expect(pointMarks().length).toBeGreaterThan(0);

    // End of animation: all trajectory pieces and all state points visible
    await act(async () => flush(6000));
    expect(pathEls().length).toBeGreaterThanOrEqual(4);
    expect(pointMarks().length).toBe(cycleSpec.series[0].points.length);

    // Replay resets to 0
    frames.length = 0;
    await m.rerender(<DynKiceScatterChart spec={cycleSpec} animateOnView={false} replayKey={1} />);
    expect(frames.length).toBeGreaterThan(0);
    expect(pathEls()).toHaveLength(0);

    await m.unmount();
  });

  it("shows live coordinate crosshairs, KICE-font tooltip with symbolic coords & bubble size, legend hover, and keyboard nav", async () => {
    const spec = loadScatterSpec("2023-CSAT-segyeji-Q15-F01.json");
    const hovered: (KiceChartEvent | null)[] = [];
    const clicked: KiceChartEvent[] = [];

    const m = await mount(
      <DynKiceScatterChart
        spec={spec}
        animate={false}
        onHover={(e) => hovered.push(e)}
        onClick={(e) => clicked.push(e)}
      />,
    );

    const ptsGroup = findAll(m.container, (n) => n.attrs.get("class") === "kc-points")[0];
    const marks = findAll(ptsGroup, (n) => n.attrs.get("class") === "kc-mark");
    expect(marks.length).toBe(12);

    // Hover point "일본" (series 1, index 5)
    await act(async () => {
      (getReactProps(marks[5]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });

    // Live X/Y coordinate crosshairs appear
    expect(findAll(m.container, (n) => n.attrs.get("class") === "kc-scatter-crosshair")).toHaveLength(1);
    const tip = findAll(m.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(tip).toBeDefined();
    expect(tip.style.fontFamily).toBe(kicePrintTheme.hangulSerifFont);
    expect(tip.textContent).toContain("일본");
    expect(tip.textContent).toContain("25");
    expect(tip.textContent).toContain("29");
    expect(hovered[hovered.length - 1]?.label).toBe("일본");

    // Legend hover dims other series
    const legendItems = findAll(m.container, (n) => n.attrs.get("class") === "kc-legend-item");
    expect(legendItems).toHaveLength(2);
    await act(async () => {
      (getReactProps(legendItems[0]).onPointerEnter as (() => void))();
    });
    expect(legendItems[1].attrs.get("opacity")).toBe("0.42");

    // Keyboard navigation & click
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
    await m.unmount();

    // Bubble scatter tooltip includes size value
    const bubbleM = await mount(<DynKiceScatterChart spec={climateBubbleFixture as KiceScatterSpec} animate={false} />);
    const bMarks = findAll(findAll(bubbleM.container, (n) => n.attrs.get("class") === "kc-points")[0], (n) => n.attrs.get("class") === "kc-mark");
    await act(async () => {
      (getReactProps(bMarks[0]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });
    const bTip = findAll(bubbleM.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(bTip.textContent).toContain("호우 일수");
    await bubbleM.unmount();
  });
});
