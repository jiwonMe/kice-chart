import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isSvgElement, kicePrintTheme, renderKiceChart, renderKiceSvg, validateKiceSpec, type SvgElement, type KicePiePlateSpec, type KicePieSpec } from "../src/index";
import { annularArcPath, sectors, wallPaths } from "../src/charts/pie/geometry";

const root = new URL("../../../examples/kice-pie/", import.meta.url);
const files = readdirSync(root).filter(f => /^\d{4}-.*\.json$/.test(f));
const specFor = (file: string): KicePieSpec | KicePiePlateSpec => JSON.parse(readFileSync(new URL(file, root), "utf8"));
const cuts: Record<string, number[]> = JSON.parse(readFileSync(new URL("crops.json", root), "utf8"));
const label = (value: number) => ({ value, label: "" });

describe("pie geometry", () => {
  it("closes both rings at the same angle, skips zero values and keeps the intended hierarchy", () => {
    const keys = sectors([2, 0, 3].map(label), 45);
    expect(keys.map(({ index, start, end }) => [index, start, end])).toEqual([[0, 45, 189], [2, 189, 405]]);
    const geo = specFor("2027-CSAT-earth2-Q10-F02.json");
    if (!("slices" in geo)) throw Error("expected a concentric pie");
    const inner = sectors(geo.slices, 0), outer = sectors(geo.outerSlices!, 0);
    expect(outer[3].slice.label).toBe("원생 누대");
    expect(outer[3].start).toBeCloseTo(inner[1].start);
    expect(outer[4].end).toBeCloseTo(inner[1].end);
  });

  it("draws a complete annulus without a radial seam and extrudes only visible walls", () => {
    const path = annularArcPath(0, 0, 20, 40, 45, 405);
    expect(path.match(/ A /g)).toHaveLength(4);
    expect(path).not.toContain(" L ");
    expect(wallPaths(0,0,40,90,270,8,false)).toHaveLength(1);
    expect(wallPaths(0,0,20,90,270,8,true)).toEqual([]);
  });

  it("keeps perimeter marks separate from sector boundaries and uses the pluggable math backend", () => {
    const tex: string[] = [];
    const { svg } = renderKiceChart({ type: "kice-pie", slices: [{ value: 1, label: "", displayValue: "$\\frac{1}{5}$" }, label(4)], divisions: 5 },
      { mathRenderer: (expr) => { tex.push(expr); return null; } });
    expect(tex).toEqual(["\\frac{1}{5}"]);
    expect(svg).toContain("kc-math-fraction");
    expect(svg.match(/<path /g)).toHaveLength(2);
    expect(svg.match(/<line /g)).toHaveLength(6); // five rim ticks and the fraction rule
  });

  it.each([
    [{ plots: [] }, "$.plots"],
    [{ plots: [{ slices: [label(1)], divisions: Infinity }] }, "$.plots[0].divisions"],
    [{ slices: [label(0)] }, "$.slices"],
    [{ slices: [label(-5), label(10)] }, "$.slices[0].value"],
    [{ slices: [label(5)], outerSlices: [label(1)], innerRadiusRatio: 0.8 }, "$.innerRadiusRatio"],
    [{ slices: [{ ...label(1), leader: [[1]] }] }, "$.slices[0].leader"],
  ])("rejects invalid geometry with a diagnostic path", (fields, expected) => {
    expect(validateKiceSpec({ type: "kice-pie", ...(fields as object) }).errors.map(e => e.path)).toContain(expected);
  });
});

describe("reference pie typography", () => {
  // Inspect the glyph-bearing tspan, not the baseline font on its parent <text>.
  function runs(el: SvgElement): SvgElement[] {
    return el.tag === "tspan" ? [el] : el.children.filter(isSvgElement).flatMap(runs);
  }
  const { hangulGothicFont, hangulSerifFont, mathFontFamily } = kicePrintTheme;
  it.each([
    ["2026-JUN-segyeji-Q15-F01", "미국", hangulGothicFont], // center
    ["2026-JUN-segyeji-Q15-F01", "원자력", hangulGothicFont], // external leader
    ["2026-JUN-segyeji-Q15-F01", "(가)", hangulSerifFont], // explicit exception on that same ring
    ["2024-JUN-sahoe-Q11-F01", "조부모 세대", hangulGothicFont], // panel heading
    ["2027-SEP-segyeji-Q13-F01", "(백만 달러)", hangulGothicFont],
    ["2027-SEP-segyeji-Q13-F01", "305,499", mathFontFamily],
    ["2027-SEP-segyeji-Q13-F01", "(가)", hangulSerifFont], // panel ID, not heading text
    ["2023-JUN-earth2-Q01-F01", "(총 매장량: ", hangulGothicFont],
    ["2027-SEP-hangukji-Q11-F01", "(기상청)", hangulGothicFont],
  ])("selects the reference font for %s / %s", (id, glyphs, expected) => {
    const matches = runs(renderKiceChart(specFor(id + ".json")).node).filter(r => r.children.includes(glyphs));
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every(r => r.attrs["font-family"] === expected)).toBe(true);
  });
});

describe("pie reference plates", () => {
  const ids = [...new Set(files.map(f => f.split(/--|\.json/)[0]))].sort();
  it("tracks every source ID and agrees with local source sizes / crop rectangles when available", () => {
    expect(ids).toHaveLength(34);
    const refs = new URL("../../../references/", import.meta.url);
    if (!existsSync(refs)) return; // source images are not distributed with the repository
    const groups = readdirSync(refs, { withFileTypes: true }).filter(e => e.isDirectory());
    const parent = groups.map(g => new URL(`${g.name}/`, refs)).flatMap(g => readdirSync(g,{withFileTypes: true})
      .filter(f => f.name.normalize("NFC") === "구성비 원·도넛 그래프" && f.isDirectory()).map(f => new URL(`${f.name}/`, g)))[0];
    if (!parent) return;
    const sources = readdirSync(parent).filter(f => f.endsWith(".png"));
    expect(sources.map(f => f.slice(f.lastIndexOf("_") + 1, -4)).sort()).toEqual(ids);
    for (const file of files) {
      const id = file.split(/--|\.json/)[0];
      const png = readFileSync(new URL(sources.find(f => f.endsWith(`${id}.png`))!, parent));
      const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
      const [x,y,cw,ch] = cuts[file.slice(0,-5)] ?? [0,0,w,h];
      const spec = specFor(file);
      expect([cw,ch]).toEqual([spec.width,spec.height]);
      expect(x >= 0 && y >= 0 && x+cw <= w && y+ch <= h).toBe(true);
    }
  });
  it.each(files)("renders %s as editable sectors, not an embedded reference", file => {
    const spec = specFor(file);
    const svg = renderKiceSvg(spec);
    expect(svg).toContain('class="kc-pie-slices"');
    expect(svg).not.toMatch(/NaN|Infinity|<image\b|<foreignObject\b/);
    expect(svg.match(/class="kc-pie-plot"/g)).toHaveLength("plots" in spec ? spec.plots.length : 1);
  });
});
