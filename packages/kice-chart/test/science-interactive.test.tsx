import { readdirSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { act, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { kicePrintTheme, renderKiceSvg, validateKiceSpec, type KiceChartSpec, type KiceEnergyLevelSpec, type KiceTSDiagramSpec } from "../src/index";
import { KiceChart, KiceEnergyLevelChart, KiceTSDiagramChart } from "../src/react";

const HTML = "http://www.w3.org/1999/xhtml";
const examplesRoot = resolve(__dirname, "../../../examples");

function walkJson(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...walkJson(full));
    else if (extname(e.name) === ".json") out.push(full);
  }
  return out.sort();
}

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

describe("kice-scatter extended (cycle + trajectory + bubble) & kice-science (phase + energy + polar + ts + contour)", () => {
  it("validates and renders every scatter-family and scientific reference JSON via static SVG and interactive SSR", () => {
    const scatterFiles = walkJson(join(examplesRoot, "kice-scatter"));
    const scienceFiles = walkJson(join(examplesRoot, "kice-science"));
    expect(scatterFiles.length).toBeGreaterThanOrEqual(25);
    expect(scienceFiles.length).toBeGreaterThanOrEqual(11);

    for (const file of [...scatterFiles, ...scienceFiles]) {
      const spec = JSON.parse(readFileSync(file, "utf8")) as KiceChartSpec;
      const v = validateKiceSpec(spec);
      expect(v.valid, `${file}: ${JSON.stringify(v.errors)}`).toBe(true);
      const svg = renderKiceSvg(spec);
      expect(svg, file).toContain("<svg");
      const ssr = renderToStaticMarkup(<KiceChart spec={spec} />);
      expect(ssr, file).toContain("kc-root");
    }
  });
});

describe("scientific charts browser animation & interaction", () => {
  let doc: FakeNode & Record<string, unknown>;
  let createRoot: typeof import("react-dom/client").createRoot;
  let DynEnergy: typeof KiceEnergyLevelChart;
  let DynTS: typeof KiceTSDiagramChart;

  beforeAll(async () => {
    doc = installDom();
    vi.resetModules();
    const [client, reactMod] = await Promise.all([import("react-dom/client"), import("../src/react")]);
    createRoot = client.createRoot;
    DynEnergy = reactMod.KiceEnergyLevelChart;
    DynTS = reactMod.KiceTSDiagramChart;
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  const mount = async (el: ReactNode) => {
    const container = (doc.body as FakeNode).appendChild(new FakeNode(1, "div", doc));
    const root = createRoot(container as unknown as HTMLElement);
    await act(async () => root.render(el));
    return {
      container,
      unmount: async () => {
        await act(async () => root.unmount());
      },
    };
  };

  it("animates energy levels & transition arrows in physical direction and shows ΔE + emission/absorption tooltip on hover", async () => {
    frames.length = 0;
    const spec = JSON.parse(
      readFileSync(join(examplesRoot, "kice-science/energy/2027-CSAT-physics1-Q04-F01.json"), "utf8"),
    ) as KiceEnergyLevelSpec;
    const m = await mount(<DynEnergy spec={spec} animateOnView={false} />);
    expect(frames.length).toBeGreaterThan(0);
    await act(async () => flush(6000));

    const transG = findAll(m.container, (n) => n.attrs.get("class") === "kc-energy-transitions")[0];
    const transMarks = findAll(transG, (n) => n.attrs.get("class") === "kc-mark");
    expect(transMarks).toHaveLength(3);

    // Hover transition "a" (n=2 -> n=1 emission, ΔE = 0.75 E_0)
    await act(async () => {
      (getReactProps(transMarks[0]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });
    const tip = findAll(m.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(tip).toBeDefined();
    expect(tip.style.fontFamily).toBe(kicePrintTheme.hangulSerifFont);
    expect(tip.textContent).toContain("광자 방출");
    expect(tip.textContent).toContain("0.75");
    await m.unmount();
  });

  it("computes live physical UNESCO seawater density (σ_t) in T-S diagram hover tooltips", async () => {
    const spec = JSON.parse(
      readFileSync(join(examplesRoot, "kice-science/ts/2023-SEP-earth1-Q03-F01.json"), "utf8"),
    ) as KiceTSDiagramSpec;
    const m = await mount(<DynTS spec={spec} animate={false} />);
    const ptsG = findAll(m.container, (n) => n.attrs.get("class") === "kc-ts-points")[0];
    const ptMarks = findAll(ptsG, (n) => n.tagName === "G" && n.attrs.get("class") === "kc-mark");
    expect(ptMarks.length).toBeGreaterThan(5);

    await act(async () => {
      (getReactProps(ptMarks[0]).onPointerEnter as ((e: { pointerType: string }) => void))({ pointerType: "mouse" });
    });
    const tip = findAll(m.container, (n) => n.attrs.get("class") === "kc-tip")[0];
    expect(tip).toBeDefined();
    expect(tip.textContent).toContain("psu");
    expect(tip.textContent).toContain("kg/m");
    expect(findAll(m.container, (n) => n.attrs.get("class") === "kc-ts-crosshair")).toHaveLength(1);
    await m.unmount();
  });
});
