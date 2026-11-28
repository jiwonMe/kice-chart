import { describe, expect, it } from "vitest";
import { renderKiceChart, scaleLinear, validateKiceSpec, type KiceBarSpec, type SvgElement } from "../src";
import { brokenBarScale } from "../src/charts/barBreak";

const spec: KiceBarSpec = {
  type: "kice-bar", categories: ["A", "B"], series: [{ label: "원유", values: [10, 80] }],
  plotRect: { x: 50, y: 20, w: 200, h: 100 }, yAxis: { domain: [0, 100], ticks: [0, 10, { value: 50, label: "omitted" }, 80] },
  valueBreak: { domain: [20, 60], at: 0.5, gap: 4 },
};

function elements(node: SvgElement, cls: string): SvgElement[] {
  if (node.attrs.class === cls) return node.children.filter((c): c is SvgElement => !!c && typeof c === "object" && "tag" in c);
  return node.children.flatMap(c => c && typeof c === "object" && "tag" in c ? elements(c, cls) : []);
}

describe("reference bar layout", () => {
  it.each([false, true])("maps both unbroken intervals, inverted: %s", reverse => {
    const scale = brokenBarScale(scaleLinear(reverse ? [100, 0] : [0, 100], [120, 20]), spec.valueBreak);
    for (const v of [0, 10, 20, 50, 60, 80, 100]) expect(scale.invert(scale(v))).toBeCloseTo(v);
    expect(Math.abs(scale(20) - scale(60))).toBe(4);
    expect((scale(20) + scale(60)) / 2).toBe(70);
    expect(scale(80)).toBe(reverse ? 96 : 44);
  });

  it("uses the scale for both bars and ticks, omits break ticks, then masks the plot and both spines", () => {
    const { svg, node } = renderKiceChart(spec);
    expect(elements(node, "kc-bars").map(n => n.attrs.y)).toEqual([96.5, 44.5]);
    expect(svg).not.toContain("omitted");
    expect(svg.indexOf('class="kc-bar-value-break"')).toBeGreaterThan(svg.indexOf('class="kc-axes"'));
    expect(elements(node, "kc-bar-value-break")).toHaveLength(2);
  });

  it("limits a local break to the spine and the bar actually crossing the interval", () => {
    const { node } = renderKiceChart({ ...spec, valueBreak: { ...spec.valueBreak!, local: true } });
    // Two paths (paper and outlines) per interrupted mark. A = 10 lies below the cut.
    expect(elements(node, "kc-bar-value-break")).toHaveLength(4);
  });

  it("keeps the swatches in reading order on a measured multi-row legend", () => {
    const { node } = renderKiceChart({ ...spec, legend: { origin: [20, 24], columns: 2,
      swatchSize: [18, 12], rowHeight: 19, items: ["A", "작물", "B"].map(label => ({ label })) } });
    const [box, ...marks] = elements(node, "kc-legend").filter(n => n.tag === "rect");
    expect([box.attrs.x, box.attrs.y, box.attrs.height]).toEqual([20.5, 24.5, 45]);
    expect(marks.map(m => m.attrs.width)).toEqual([18, 18, 18]);
    expect(marks[0].attrs.y).toBe(marks[1].attrs.y);
    expect(marks[0].attrs.x).toBe(marks[2].attrs.x);
    expect(Number(marks[2].attrs.y) - Number(marks[0].attrs.y)).toBe(19);
  });

  it("rejects malformed measured layouts before rendering, but accepts missing observations", () => {
    const errors = validateKiceSpec({ ...spec, plotRect: { x: 1, y: 2, w: -1, h: 2 }, categoryBand: { centers: [2] },
      valueBreak: { domain: [60, 60], at: 3 }, legend: { columns: -1 } }).errors;
    expect(errors.map(e => e.path.split('.').at(-1))).toEqual(expect.arrayContaining(["plotRect", "centers", "domain", "at", "columns"]));
    expect(validateKiceSpec({ ...spec, series: [{ label: "s", values: [null, 0] }] }).valid).toBe(true);
  });
});
