import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { act, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { kicePrintTheme, type KiceChartSpec, type KicePiePlateSpec, type KicePieSpec } from "../src/index";
import { KiceChart, KicePieChart, type KiceChartEvent } from "../src/react";
import { geologyDualPieFixture } from "./fixtures";

const HTML = "http://www.w3.org/1999/xhtml";
const pieDir = resolve(__dirname, "../../../examples/kice-pie");
const loadPieSpec = (file: string) => JSON.parse(readFileSync(join(pieDir, file), "utf8")) as KicePieSpec | KicePiePlateSpec;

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

describe("kice-pie SSR rendering", () => {
  it("renders every real KICE pie example JSON in examples/kice-pie via <KiceChart> without errors", () => {
    const files = readdirSync(pieDir).filter((f) => /^\d{4}-.*\.json$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(34);
    for (let i = 0; i < files.length; i++) {
      const spec = loadPieSpec(files[i]);
      const html = renderToStaticMarkup(<KiceChart spec={spec as KiceChartSpec} idPrefix={`pie-${i}`} />);
      expect(html, files[i]).toContain("<svg");
      expect(html, files[i]).toContain("kc-root");
      expect(html, files[i]).toContain("kc-pie-slices");
      expect(html, files[i]).toContain("kc-pie-slice");
    }
  });
});

describe("kice-pie browser animation & interaction", () => {
  let doc: FakeNode & Record<string, unknown>;
  let createRoot: typeof import("react-dom/client").createRoot;
  let DynKiceChart: typeof KiceChart;
  let DynKicePieChart: typeof KicePieChart;

  beforeAll(async () => {
    doc = installDom();
    vi.resetModules();
    const [client, reactMod] = await Promise.all([import("react-dom/client"), import("../src/react")]);
    createRoot = client.createRoot;
    DynKiceChart = reactMod.KiceChart;
    DynKicePieChart = reactMod.KicePieChart;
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

  it("sweeps slices clockwise on entrance and restarts cleanly on replayKey change", async () => {
    frames.length = 0;
    const spec: KicePieSpec = {
      type: "kice-pie",
      slices: [
        { label: "A", value: 40, fill: "solid-mid" },
        { label: "B", value: 35, fill: "hatch-45" },
        { label: "C", value: 25, fill: "solid-white" },
      ],
    };
    const m = await mount(<DynKicePieChart spec={spec} animateOnView={false} />);
    expect(frames.length).toBeGreaterThan(0);

    const slicePaths = () => findAll(m.container, (n) => n.tagName === "PATH" && (n.attrs.get("class") ?? "").includes("kc-pie-slice"));
    // At sweep=0 before frames flush, no slice arcs are drawn yet
    expect(slicePaths()).toHaveLength(0);

    // Mid-sweep: partial slices appear
    await act(async () => flush(280));
    expect(slicePaths().length).toBeGreaterThan(0);

    // End of sweep: all 3 slices fully rendered
    await act(async () => flush(6000));
    expect(slicePaths()).toHaveLength(3);

    // Replay resets sweep to 0 and runs again
    frames.length = 0;
    await m.rerender(<DynKicePieChart spec={spec} animateOnView={false} replayKey={1} />);
    expect(frames.length).toBeGreaterThan(0);
    expect(slicePaths()).toHaveLength(0);
    await act(async () => flush(6000));
    expect(slicePaths()).toHaveLength(3);

    await m.unmount();
  });

  it("pulls out active slice on hover, resolves shared-legend names, highlights across multi-pie plates, and formats KICE tooltip typography", async () => {
    const multiDonut = loadPieSpec("2027-SEP-segyeji-Q13-F01.json");
    const hovered: (KiceChartEvent | null)[] = [];
    const clicked: KiceChartEvent[] = [];

    const m = await mount(
      <DynKiceChart
        spec={multiDonut}
        animate={false}
        onHover={(e) => hovered.push(e)}
        onClick={(e) => clicked.push(e)}
      />,
    );

    const slicePaths = findAll(m.container, (n) => n.tagName === "PATH" && (n.attrs.get("class") ?? "").includes("kc-pie-slice"));
    expect(slicePaths).toHaveLength(12); // 3 donuts x 4 slices

    // Hover 2nd slice of first donut (empty slice.label, fill="dots" -> resolves to legend "연료 및 광물", 75%)
    await act(async () => {
      (getReactProps(slicePaths[1]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });

    // Active slice pulls out via translate(...)
    expect(String(slicePaths[1].style.transform ?? "")).toContain("translate(");
    // Sibling slice in same donut dims to 0.38
    expect(slicePaths[0].attrs.get("opacity")).toBe("0.38");
    // Matching legend category on sibling donuts (index 5 & 9) stays at opacity 1 for cross-plot comparison!
    expect(slicePaths[5].attrs.get("opacity")).toBe("1");
    expect(slicePaths[9].attrs.get("opacity")).toBe("1");

    const tip = findAll(m.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(tip).toBeDefined();
    expect(tip.style.fontFamily).toBe(kicePrintTheme.hangulSerifFont);
    expect(tip.textContent).toContain("(가)");
    expect(tip.textContent).toContain("연료 및 광물");
    expect(tip.textContent).toContain("75");
    expect(hovered[hovered.length - 1]?.label).toContain("연료 및 광물");

    // Click triggers onClick
    await act(async () => {
      (getReactProps(slicePaths[1]).onClick as (() => void))();
    });
    expect(clicked).toHaveLength(1);

    // Hovering legend item 2 ("공산품") pulls out matching slices across ALL 3 donuts simultaneously!
    const legendItems = findAll(m.container, (n) => n.attrs.get("class") === "kc-legend-item");
    expect(legendItems).toHaveLength(4);
    await act(async () => {
      (getReactProps(legendItems[2]).onPointerEnter as (() => void))();
    });
    expect(slicePaths[2].attrs.get("opacity")).toBe("1");
    expect(slicePaths[6].attrs.get("opacity")).toBe("1");
    expect(slicePaths[10].attrs.get("opacity")).toBe("1");
    expect(String(slicePaths[6].style.transform ?? "")).toContain("translate(");
    expect(slicePaths[0].attrs.get("opacity")).toBe("0.32");

    await m.unmount();
  });

  it("supports keyboard navigation and safe dynamic data updates on concentric and 3D pies", async () => {
    const dualSpec = geologyDualPieFixture as KicePieSpec;
    const clicked: KiceChartEvent[] = [];
    const m = await mount(<DynKicePieChart spec={dualSpec} animateOnView={false} onClick={(e) => clicked.push(e)} />);
    await act(async () => flush(6000));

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

    // Transition smoothly to a 3D depth-extruded pie with fewer slices
    const extruded: KicePieSpec = {
      type: "kice-pie",
      depth: 12,
      slices: [
        { label: "X", value: 60, fill: "solid-mid" },
        { label: "Y", value: 40, fill: "solid-white" },
      ],
    };
    await m.rerender(<DynKicePieChart spec={extruded} animateOnView={false} />);
    await act(async () => flush(150));
    await act(async () => flush(6000));
    expect(findAll(m.container, (n) => n.attrs.get("class") === "kc-pie-walls")).toHaveLength(1);

    await m.unmount();
  });
});
