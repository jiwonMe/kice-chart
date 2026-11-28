import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderKiceChart, type KiceChartSpec } from "../src";

const examples = new URL("../../../examples/kice-bar/", import.meta.url);
const load = (url: URL) => JSON.parse(readFileSync(url, "utf8"));

describe.each(["comparison", "composition"])("reference examples: %s", group => {
  const dir = new URL(`${group}/`, examples);
  const files = readdirSync(dir);
  const crops = Object.assign({}, ...files.filter(n => /^crops.*\.json$/.test(n)).map(n => load(new URL(n, dir))));
  it.each(files.filter(n => /^\d{4}-.*\.json$/.test(n)))("renders %s as editable vectors", file => {
    const spec: KiceChartSpec = load(new URL(file, dir));
    const { svg, width, height } = renderKiceChart(spec);
    expect(svg).not.toMatch(/NaN|Infinity|<image\b/);
    const crop = crops[file.slice(0, -5)];
    if (crop) expect([width, height]).toEqual(crop.slice(2));
  });
});

// Measurements taken directly from the grayscale source at its native 498 × 228.
// Geometry is independent of the installed Korean/Latin fallback fonts.
it("aligns the three pH bars to the printed tips and baseline within one source pixel", () => {
  const { node } = renderKiceChart(load(new URL("comparison/2027-CSAT-chem1-Q16-F01.json", examples)));
  const group = node.children.find(c => c && typeof c === "object" && "tag" in c && c.attrs.class === "kc-bars");
  if (!group || typeof group !== "object" || !("tag" in group)) throw new Error("missing bars");
  expect(group.children).toHaveLength(3);
  for (const [i, rect] of group.children.entries()) {
    if (!rect || typeof rect !== "object" || !("tag" in rect)) throw new Error("missing rect");
    const { x, y, width, height } = rect.attrs;
    const actual = [Number(x), Number(y), Number(width), Number(y) + Number(height)];
    const expected = [[199, 114, 35, 184], [298, 67, 35, 184], [398, 67, 35, 184]][i];
    actual.forEach((v, j) => expect(Math.abs(v - expected[j])).toBeLessThanOrEqual(1));
  }
});
