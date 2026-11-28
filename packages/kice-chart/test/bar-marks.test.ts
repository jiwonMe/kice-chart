import { describe, expect, it } from "vitest";
import { kicePrintTheme as theme, renderKiceBar, serializeSvg, type KiceBarSpec, type SvgChild, type SvgElement } from "../src/index";

function render(spec: Partial<KiceBarSpec>) {
  const { node } = renderKiceBar({ type: "kice-bar", categories: ["A", "B"], series: [], legend: { position: "none" }, ...spec });
  function group(cls: string) {
    const visit = (n: SvgChild): SvgElement | undefined => {
      if (!n || typeof n === "string" || !("tag" in n)) return;
      if (n.attrs.class === cls) return n;
      for (const child of n.children) {
        const found = visit(child);
        if (found) return found;
      }
    };
    return (visit(node)?.children ?? []) as SvgElement[];
  }
  return { bars: group("kc-bars"), labels: group("kc-bar-labels"), connectors: group("kc-stack-connectors"), svg: serializeSvg(node) };
}

const attr = (n: SvgElement, key: string) => Number(n.attrs[key]);
const text = (n: SvgElement) => serializeSvg(n).replace(/<[^>]+>/g, "");

describe("KICE bar marks", () => {
  it("uses the category's pattern or series fill and centers selective multiline labels on the bar", () => {
    const { bars, labels, svg } = render({
      categories: ["A", "B", "C"], labelPosition: "inside",
      series: [{ label: "S", values: [20, 40, 80], fill: "solid-black", fills: ["dots", null, "dots"], labels: ["A & B", "연료\n광물"] }],
    });
    expect(bars.map(n => n.attrs.fill)).toEqual(["url(#kc-pat-dots)", theme.fills.black, "url(#kc-pat-dots)"]);
    expect(svg.match(/<pattern /g)).toHaveLength(1);
    expect(labels.map(text)).toEqual(["A &amp; B", "연료", "광물"]);
    expect(labels[0].attrs["paint-order"]).toBe("stroke");
    expect(labels[1].attrs.fill).toBe(theme.paper);
    expect(attr(labels[1], "x")).toBeCloseTo(attr(bars[1], "x") + attr(bars[1], "width") / 2);
    expect((attr(labels[1], "y") + attr(labels[2], "y")) / 2).toBeCloseTo(attr(bars[1], "y") + attr(bars[1], "height") / 2);
  });

  it.each([0, 2, 7])("keeps grouped bars in series order with a %i px gap", gap => {
    const { bars } = render({ groupGap: gap === 2 ? undefined : gap, series: [{ label: "first", values: [2, 3] }, { label: "second", values: [3, 2] }] });
    expect(bars).toHaveLength(4);
    for (const i of [0, 2]) expect(attr(bars[i + 1], "x") - attr(bars[i], "x") - attr(bars[i], "width")).toBeCloseTo(gap);
    expect(attr(bars[2], "x")).toBeGreaterThan(attr(bars[1], "x") + attr(bars[1], "width"));
  });

  it("bounds an oversized group gap without negative or collapsed bars", () => {
    const { bars } = render({ width: 180, groupGap: 1000, series: Array.from({ length: 40 }, (_, i) => ({ label: String(i), values: [i + 1, 1] })) });
    expect(bars).toHaveLength(80);
    expect(bars.every(n => attr(n, "width") > 0)).toBe(true);
    expect(attr(bars[39], "x") + attr(bars[39], "width")).toBeLessThan(attr(bars[40], "x"));
  });

  it("uses the zero-facing edge of a cropped negative domain and follows reversed scale direction for tip labels", () => {
    const { bars, labels } = render({ orientation: "horizontal", xAxis: { domain: [-10, -4], reverse: true }, showValues: true,
      categories: ["A", "B", "C", "D"], series: [{ label: "s", values: [-8, -10, -15, -2] }] });
    expect(bars).toHaveLength(3);
    expect(attr(bars[0], "x")).toBeCloseTo(attr(bars[1], "x"));
    expect(attr(bars[0], "width") / attr(bars[1], "width")).toBeCloseTo(4 / 6);
    expect(attr(bars[2], "width")).toBeCloseTo(attr(bars[1], "width"));
    expect(labels.map(text)).toEqual(["−8", "−10"]);
    expect(labels[0].attrs["text-anchor"]).toBe("start");
    expect(attr(labels[0], "x")).toBeGreaterThan(attr(bars[0], "x") + attr(bars[0], "width"));
  });

  it("clips cumulative intervals without restarting the stack at the crop", () => {
    const { bars, labels } = render({ categories: ["A"], yAxis: { domain: [4, 10] }, layout: "stacked", showValues: true,
      series: [1, 5, 8, 10].map(v => ({ label: String(v), values: [v] })) });
    // Visible segments are [4,6] and [6,10], although their actual values are 5 and 8.
    expect(bars).toHaveLength(2);
    expect(attr(bars[0], "height") / attr(bars[1], "height")).toBeCloseTo(0.5);
    expect(attr(bars[1], "y") + attr(bars[1], "height")).toBeCloseTo(attr(bars[0], "y"));
    expect(labels.map(text)).toEqual(["5", "8"]);
  });

  it("accumulates positive and negative segments independently", () => {
    const { bars } = render({ categories: ["A"], layout: "stacked", series: [4, -2, 2, -3].map(v => ({ label: "s", values: [v] })) });
    expect(attr(bars[0], "y") + attr(bars[0], "height")).toBeCloseTo(attr(bars[1], "y"));
    expect(attr(bars[2], "y") + attr(bars[2], "height")).toBeCloseTo(attr(bars[0], "y"));
    expect(attr(bars[1], "y") + attr(bars[1], "height")).toBeCloseTo(attr(bars[3], "y"));
  });

  it.each(["horizontal", "vertical"] as const)("normalizes %s percent bars and connects only adjacent internal edges", orientation => {
    const { bars, labels, connectors } = render({ orientation, layout: "percent", stackConnectors: true, showValues: true,
      categories: ["A", "B", "C", "D"], series: [{ label: "s", values: [1, 2, 0, 1], labels: [null, "연료", null, ""] }, { label: "t", values: [3, 1, 0, 3] }] });
    expect(labels.map(text)).toEqual(["25.0", "75.0", "연료", "33.3", "75.0"]);
    expect(bars).toHaveLength(6);
    expect(connectors).toHaveLength(1); // no total outline, and no B→D bridge over empty C
    const c = connectors[0];
    const h = orientation === "horizontal";
    const extent = h ? "width" : "height";
    expect(attr(bars[1], extent)).toBeCloseTo(3 * attr(bars[0], extent));
    expect(attr(bars[0], extent) + attr(bars[1], extent)).toBeCloseTo(attr(bars[2], extent) + attr(bars[3], extent));
    expect(attr(c, h ? "y1" : "x1")).toBeCloseTo(attr(bars[0], h ? "y" : "x") + attr(bars[0], h ? "height" : "width"));
    expect(attr(c, h ? "y2" : "x2")).toBeCloseTo(attr(bars[2], h ? "y" : "x"));
    expect(attr(c, h ? "x1" : "y1")).toBeCloseTo(h ? attr(bars[1], "x") : attr(bars[0], "y"));
    expect(attr(c, h ? "x2" : "y2")).toBeCloseTo(h ? attr(bars[3], "x") : attr(bars[2], "y"));
  });

  it("honors empty overrides, omits missing values, and distinguishes measured zeroes", () => {
    const { bars, labels, connectors } = render({ categories: ["A", "B", "C", "D"], showValues: true, stackConnectors: true,
      series: [{ label: "s", values: [0, null, 1], labels: [null, "missing", "", "absent"] }] });
    expect(connectors).toHaveLength(0);
    expect(bars).toHaveLength(1);
    expect(labels.map(text)).toEqual(["0"]);
  });

  it("aligns bar baseline edges directly onto the crisp axis and zero lines without a 0.5px offset", () => {
    const { node: vNode } = renderKiceBar({
      type: "kice-bar", frame: "axes", plotRect: { x: 40, y: 20, w: 120, h: 100 },
      categories: ["A", "B"], series: [{ label: "s", values: [4, 8] }],
      yAxis: { domain: [0, 10], ticks: [0] }, xAxis: { arrow: false }, legend: { position: "none" },
    });
    const vKids = vNode.children.filter((c): c is SvgElement => !!c && typeof c === "object" && "tag" in c);
    const vBar = (vKids.find(n => n.attrs.class === "kc-bars")!.children[0] as SvgElement);
    const xAxisLine = (vKids.find(n => n.attrs.class === "kc-axes")!.children as SvgElement[]).find(n => n.tag === "line" && n.attrs.y1 === n.attrs.y2)!;
    expect(Number(vBar.attrs.y) + Number(vBar.attrs.height)).toBe(Number(xAxisLine.attrs.y1));

    const { node: hNode } = renderKiceBar({
      type: "kice-bar", orientation: "horizontal", frame: "axes", plotRect: { x: 40, y: 20, w: 120, h: 100 },
      categories: ["A"], series: [{ label: "s", values: [5] }],
      xAxis: { domain: [0, 10], ticks: [0] }, legend: { position: "none" },
    });
    const hKids = hNode.children.filter((c): c is SvgElement => !!c && typeof c === "object" && "tag" in c);
    const hBar = (hKids.find(n => n.attrs.class === "kc-bars")!.children[0] as SvgElement);
    const yAxisLine = (hKids.find(n => n.attrs.class === "kc-axes")!.children as SvgElement[]).find(n => n.tag === "line" && n.attrs.x1 === n.attrs.x2)!;
    expect(Number(hBar.attrs.x)).toBe(Number(yAxisLine.attrs.x1));
  });
});
