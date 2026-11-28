import { describe, expect, it } from "vitest";
import { kicePrintTheme, renderKiceBar, serializeSvg, type KiceBarSpec, type SvgElement } from "../src/index";

const plotRect = { x: 42, y: 23, w: 60, h: 36 };
function chart(extra: Partial<KiceBarSpec>) {
  const { node } = renderKiceBar({ type: "kice-bar", width: 182, height: 110, plotRect,
    categories: ["first", "second", "third"], series: [{ label: "s", values: [8, 4, 2] }],
    legend: { position: "none" }, ...extra });
  const children = (e: SvgElement) => e.children.filter((c): c is SvgElement => !!c && typeof c !== "string");
  const body = children(node);
  const group = (name: string) => children(body.find(n => n.attrs.class === name)!);
  return { body, axes: group("kc-axes"), grid: group("kc-grid"), bars: group("kc-bars"), svg: serializeSvg(node) };
}
const textOf = (n: SvgElement) => serializeSvg(n).replace(/<[^>]+>/g, "");

describe("bar frame and category layout", () => {
  it("respects even a sub-minimum measured plot, and aligns unequal category spacing with separators", () => {
    const { body, bars, axes, grid } = chart({ categoryBand: { centers: [6, 21, 49], width: 8 },
      categoryLabels: ["A", "B", "A"], categoryTicks: "boundary", xAxis: { tickDir: "cross" },
      yAxis: { domain: [0, 8], tickDir: "none", hideLabels: true }, categoryDividers: true });
    expect(body.find(n => n.tag === "rect" && n.attrs.fill === "none")?.attrs).toMatchObject({ x: 42.5, y: 23.5, width: 60, height: 36 });
    expect(bars.map(n => [n.attrs.x, n.attrs.width])).toEqual([[44, 8], [59, 8], [87, 8]]);
    expect(axes.filter(n => n.tag === "text").map(n => [textOf(n), n.attrs.x])).toEqual([["A", 48], ["B", 63], ["A", 91]]);
    expect(grid.map(n => n.attrs.x1)).toEqual([55.5, 77.5]);
    const ticks = axes.filter(n => n.tag === "line");
    expect(ticks.map(n => n.attrs.x1)).toEqual(grid.map(n => n.attrs.x1));
    expect(ticks.every(n => Number(n.attrs.y1) < 59.5 && Number(n.attrs.y2) > 59.5)).toBe(true);
  });

  it("renders independent upper percent and lower value rulers without changing bar lengths", () => {
    const { axes, bars } = chart({ orientation: "horizontal", axisMode: "value",
      xAxis: { domain: [0, 8], ticks: [4], tickDir: "none" }, x2Axis: { ticks: [{ value: 25, label: "25%" }], tickDir: "none" },
      yAxis: { hideLabels: true } });
    expect(axes.filter(n => n.tag === "text").map(n => [textOf(n), n.attrs.x, n.attrs.y])).toEqual([["4", 72.5, 72], ["25%", 57.5, 12]]);
    expect(axes.filter(n => n.tag === "line").map(n => n.attrs.y1).sort()).toEqual([23.5, 59.5]);
    expect(bars.map(n => n.attrs.width)).toEqual([60, 30, 15]);
  });

  it("moves a single value scale above the plot and reserves space for its labels", () => {
    const { axes } = chart({ plotRect: undefined, orientation: "horizontal", axisMode: "value",
      xAxis: { position: "top", domain: [0, 100], ticks: [100], unit: "(%)" }, yAxis: { hideLabels: true } });
    const label = axes.find(n => textOf(n) === "100")!;
    const shaft = axes.find(n => n.tag === "line" && n.attrs.y1 === n.attrs.y2)!;
    expect(Number(label.attrs.y)).toBeGreaterThan(10);
    expect(Number(label.attrs.y)).toBeLessThan(Number(shaft.attrs.y1));
    expect(axes.filter(n => n.tag === "text").map(textOf)).toEqual(["100", "(%)"]);
  });

  it.each(["baseline", "none"] as const)("renders %s with category names but no stray axes, ticks, or grid", axisMode => {
    const { body, axes, grid, svg } = chart({ orientation: "horizontal", axisMode, frame: "axes",
      series: [{ label: "s", values: [-5, 2, 5] }], xAxis: { domain: [-5, 5], grid: true },
      categoryTicks: "center", categoryDividers: true, categoryLabels: ["A\nB", "C", "D"] });
    expect(axes.map(textOf)).toEqual(["A", "B", "C", "D"]);
    expect(grid).toHaveLength(0);
    expect(svg).not.toContain("marker-end");
    expect(body.filter(n => n.tag === "line").map(n => n.attrs.x1)).toEqual(axisMode === "baseline" ? [72.5] : []);
  });

  it("respects measured label offsets, scales large native labels and renders native circled Unicode glyphs without synthetic circles", () => {
    const spec = { categoryBand: { centers: [8, 28, 49], width: 12 }, categoryLabels: ["㉠", "(나)", "ⓐ"],
      categoryBrackets: true, theme: { fontSize: { ...kicePrintTheme.fontSize, tick: 26 } } };
    for (const offset of [undefined, 29]) {
      const { axes, svg } = chart({ ...spec, categoryLabelOffset: offset });
      const y = 59 + (offset ?? 24.5);
      expect(axes.find(n => textOf(n) === "(나)")?.attrs.y).toBe(y);
      const circled = axes.filter(n => ["㉠", "ⓐ"].includes(textOf(n)));
      expect(circled.map(n => [textOf(n), n.attrs.x, n.attrs.y])).toEqual([["㉠", 50, y], ["ⓐ", 91, y]]);
      expect(svg).not.toContain("<circle");
      expect(axes.filter(n => n.tag === "path")).toHaveLength(3);
    }
  });

  it("places spanning group names at the midpoint of measured category centers and divides only at group ends", () => {
    const { axes, grid } = chart({ categoryBand: { centers: [8, 19, 42] }, categoryGroups: [
      { first: 0, last: 1, label: "first pair", divider: true }, { first: 2, last: 2, label: "single" }] });
    expect(axes.find(n => textOf(n) === "first pair")?.attrs).toMatchObject({ x: 55.5, y: 11 });
    expect(grid.map(n => n.attrs.x1)).toEqual([72.5]);
  });

  it("supports open-top U-frame (frame: \"u\") and custom per-side frame borders without suppressing top gridlines", () => {
    const { body, grid } = chart({
      frame: "u",
      yAxis: { domain: [0, 8], ticks: [0, 4, 8], grid: true },
    });
    const border = body.find(n => n.attrs.class === "kc-plot-border")!;
    expect(border.tag).toBe("path");
    expect(border.attrs.d).toBe("M 42.5 23.5 V 59.5 H 102.5 V 23.5");
    // Top gridline at y=8 is NOT suppressed because the top border is open; bottom at y=0 IS suppressed
    expect(grid.map(n => n.attrs.y1)).toEqual([41.5, 23.5]);

    const custom = chart({
      frame: { left: true, bottom: true, top: true },
      yAxis: { domain: [0, 8], ticks: [0, 4, 8], grid: true },
    });
    const customBorder = custom.body.find(n => n.attrs.class === "kc-plot-border")!;
    expect(customBorder.attrs.d).toContain("M 42.5 23.5 H 102.5");
    expect(customBorder.attrs.d).not.toContain("M 102.5 23.5 V 59.5");
    expect(custom.grid.map(n => n.attrs.y1)).toEqual([41.5]);
  });
});
