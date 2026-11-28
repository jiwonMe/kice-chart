import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  renderKiceCombo, renderKicePyramid, renderKiceSvg, serializeSvg,
  type KiceChartSpec, type KiceComboSpec, type KicePyramidSpec, type SvgElement,
} from "../src/index";

const root = new URL("../../../examples/kice-bar/related/", import.meta.url);
const json = <T>(file: string): T => JSON.parse(readFileSync(new URL(file, root), "utf8"));
const group = (node: SvgElement, cls: string) => (node.children as SvgElement[]).find(c => c.attrs?.class === cls)!.children as SvgElement[];
const num = (node: SvgElement, key: string) => Number(node.attrs[key]);
const plain = (node: SvgElement) => serializeSvg(node).replace(/<[^>]+>/g, "");
const bottom = (rect: SvgElement) => num(rect, "y") + num(rect, "height");

describe("related bar figures", () => {
  it("maps each PNG once, distinguishes independent panels and renders every mapped JSON", () => {
    const rows = json<{ folder: string; source: string; size: number[]; scope: string; specs: string[]; renderer: string }[]>("inventory.json");
    const crops = json<Record<string, number[]>>("crops.json");
    expect(new Set(rows.map(r => r.source)).size).toBe(20);
    expect(rows).toHaveLength(20);
    expect(rows.filter(r => r.folder === "막대·선 복합 그래프")).toHaveLength(6);
    expect(rows.filter(r => r.folder === "막대·점 복합 그래프")).toHaveLength(12);
    expect(rows.filter(r => r.folder === "좌우 대칭 막대·인구 피라미드")).toHaveLength(2);
    expect(rows.filter(r => r.renderer === "kice-bar")).toHaveLength(4);
    const specs: string[] = [];
    for (const row of rows) {
      expect(row.specs.length).toBeGreaterThan(0);
      for (const file of row.specs) {
        const spec = json<KiceChartSpec>(file);
        expect(spec.type).toBe(row.renderer);
        expect(renderKiceSvg(spec)).not.toMatch(/NaN|Infinity|<image\b/);
        const name = file.split("/").pop()!;
        specs.push(name);
        const [x, y, w, h] = crops[name.slice(0, -5)];
        expect(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= row.size[0] && y + h <= row.size[1]).toBe(true);
        expect(w === row.size[0] && h === row.size[1]).toBe(row.scope === "full");
      }
    }
    expect(specs.sort()).toEqual(readdirSync(new URL("specs/", root)).sort());
  });

  it("stacks the observed shares bottom-to-top without scaling the population line as a percentage", () => {
    const spec = json<KiceComboSpec>("specs/2023-JUN-segyeji-Q12-F01.json");
    const { node } = renderKiceCombo(spec);
    const bars = group(node, "kc-bars");
    expect(bars).toHaveLength(18);
    for (let i = 3; i < bars.length; i++) {
      expect(num(bars[i], "x")).toBe(num(bars[i - 3], "x"));
      expect(bottom(bars[i])).toBeCloseTo(num(bars[i - 3], "y"));
    }
    expect(num(bars[0], "height") / (bottom(bars[0]) - num(bars[15], "y"))).toBeCloseTo(.565);
    // Changing only the line axis must not change any percentage bar.
    const changed = renderKiceCombo({ ...spec, yAxis: { ...spec.yAxis, domain: [0, 150] } }).node;
    expect(group(changed, "kc-bars").map(b => b.attrs.height)).toEqual(bars.map(b => b.attrs.height));
    expect(group(changed, "kc-lines")[0].attrs.d).not.toBe(group(node, "kc-lines")[0].attrs.d);
  });

  it("accumulates positive and negative amounts independently and autoscales to stack totals", () => {
    const spec: KiceComboSpec = { type: "kice-combo", categories: ["A"], barLayout: "stacked", lines: [],
      bars: [4, -2, 2, -3, null].map(v => ({ label: "", values: [v] })), legend: { position: "none" }, yAxis: { step: 1 } };
    const { node } = renderKiceCombo(spec);
    const bars = group(node, "kc-bars");
    expect(bars).toHaveLength(4);
    expect(bottom(bars[2])).toBeCloseTo(num(bars[0], "y"));
    expect(bottom(bars[0])).toBeCloseTo(num(bars[1], "y"));
    expect(bottom(bars[1])).toBeCloseTo(num(bars[3], "y"));
    const labels = group(node, "kc-axes").filter(n => n.tag === "text").map(plain);
    expect(labels).toEqual(expect.arrayContaining(["6", "−5"]));
  });

  it("centers each month's unconnected point on the matching grouped bar even across zero", () => {
    const spec = json<KiceComboSpec>("specs/2023-JUN-segyeji-Q16-F01-chart.json");
    const { node } = renderKiceCombo(spec);
    const bars = group(node, "kc-bars"), points = group(node, "kc-lines");
    expect(points.map(p => p.tag)).toEqual(Array(6).fill("circle"));
    points.forEach((p, i) => expect(num(p, "cx")).toBeCloseTo(num(bars[i], "x") + num(bars[i], "width") / 2));
    expect(points[0].attrs.fill).not.toBe(points[3].attrs.fill);
    expect(group(node, "kc-category-dividers")).toHaveLength(2);
  });

  it("anchors period arrows to successive observations and supplies the second open axis", () => {
    // Geometry-only test: the economics source has no published numeric levels.
    const { node } = renderKiceCombo({ type: "kice-combo", frame: "axes", categories: ["0", "1", "2"],
      bars: [], lines: [{ label: "", axis: "y2", values: [0, 1, 0], marker: "circle" }],
      periods: [{ from: "0", to: "1", label: "A 기간" }, { from: "1", to: "2", label: "B 기간" }],
      legend: { position: "none" }, xAxis: { hideLabels: true, arrow: false } });
    const periods = group(node, "kc-periods"), points = group(node, "kc-lines").filter(n => n.tag === "circle");
    expect(periods.filter(n => n.tag === "text").map(plain)).toEqual(["A 기간", "B 기간"]);
    periods.filter(n => n.tag === "line").forEach((line, i) => {
      expect(line.attrs.x1).toBe(points[i].attrs.cx);
      expect(line.attrs.x2).toBe(points[i + 1].attrs.cx);
      expect(line.attrs["marker-end"]).toBeTruthy();
    });
    expect(group(node, "kc-axes").filter(n => n.attrs["marker-end"])).toHaveLength(2);
  });

  it("applies the common paper break to both numeric transforms", () => {
    const spec = json<KiceComboSpec>("specs/2024-JUN-hangukji-Q11-F01-chart.json");
    const cut = renderKiceCombo(spec).node, uncut = renderKiceCombo({ ...spec, valueBreak: undefined }).node;
    expect(group(cut, "kc-bar-value-break")).toHaveLength(2);
    expect(num(group(cut, "kc-bars")[0], "y")).toBeGreaterThan(num(group(uncut, "kc-bars")[0], "y"));
    expect(num(group(cut, "kc-lines")[0], "cy")).toBeGreaterThan(num(group(uncut, "kc-lines")[0], "cy"));
    expect(() => renderKiceCombo({ ...spec, valueBreak: { ...spec.valueBreak!, y2Domain: undefined } })).toThrow(/valueBreak/);
  });

  it("prints categorical labels in the central gutter and preserves equal magnitudes across sides", () => {
    const spec = json<KicePyramidSpec>("specs/2026-JUN-sahoe-Q12-F01.json");
    const { node } = renderKicePyramid(spec);
    const panel = group(node, "kc-pyramid-panel kc-categorical");
    const bars = panel.filter(n => n.tag === "rect");
    expect(bars).toHaveLength(6);
    expect(num(bars[2], "width")).toEqual(num(bars[5], "width")); // the two 50% bars
    expect(bars[2].attrs.fill).toMatch(/pat-hatch/);
    expect(bars[3].attrs.fill).toBe(bars[2].attrs.fill);
    const labels = panel.filter(n => n.tag === "text");
    expect(labels.map(plain)).toEqual(["A", "30%", "20%", "B", "50%", "30%", "C", "20%", "50%", "t+50년", "t+100년"]);
    const [a, b, c] = labels.filter(n => /^[ABC]$/.test(plain(n)));
    expect(num(a, "y")).toBeLessThan(num(b, "y"));
    expect(num(b, "y")).toBeLessThan(num(c, "y"));
    expect(num(a, "x")).toBeGreaterThan(num(bars[0], "x") + num(bars[0], "width"));
    expect(num(a, "x")).toBeLessThan(num(bars[1], "x"));
  });
});
