import { describe, expect, it } from "vitest";
import { measureYAxisMargin, renderNumericXAxis, renderNumericYAxis, type ResolvedTick } from "../src/core/frame";
import { createKatexRenderer, createMathJaxRenderer, extractTex, texToKiceInline, type KiceMathRenderer } from "../src/core/math";
import { scaleLinear } from "../src/core/scale";
import { DefsRegistry, el, isSvgElement, serializeSvg, type SvgChild, type SvgElement } from "../src/core/svg";
import { KICE_MATH_FONT, kicePrintTheme as theme, type KiceTheme } from "../src/core/theme";
import { formatKiceNumber, richText } from "../src/core/text";
import { renderKiceChart } from "../src/spec/render";
import type { KiceAxisSpec, KiceAxisTitleRenderer } from "../src/spec/types";

const plot = { x: 100, y: 22, w: 120, h: 140 };
const scale = scaleLinear([0, 10], [plot.y + plot.h, plot.y]);
const origin: ResolvedTick = { value: 0, label: "0" };

function drawY(axis: KiceAxisSpec, ticks: ResolvedTick[] = [origin], activeTheme: KiceTheme = theme) {
  return renderNumericYAxis({ scale, ticks, axis, side: "left", plot, frame: "axes", theme: activeTheme, defs: new DefsRegistry() }).axis;
}

function titleNode(axis: KiceAxisSpec, ticks?: ResolvedTick[], activeTheme: KiceTheme = theme): SvgElement {
  const node = drawY(axis, ticks, activeTheme).find((n) => String(n.attrs.class).startsWith("kc-axis-title"));
  expect(node).toBeDefined();
  return node!;
}

const childEls = (n: SvgElement): SvgElement[] => n.children.filter(isSvgElement);
const textOf = (n: SvgChild): string => {
  if (typeof n === "string") return n;
  if (!n || "raw" in n) return "";
  return n.children.map(textOf).join("");
};

describe("composable axis title layout", () => {
  it("lays out multi-column upright Korean with vertical parenthesis arcs only where parenthesized", () => {
    const n = titleNode({
      label: "심장 박동 수\t(상댓값)",
      labelVoice: "gothic",
      labelLayout: { orientation: "vertical", align: "top" },
    });
    const rows = childEls(n).filter((e) => e.tag === "text");
    expect(rows.map(textOf)).toEqual(["심", "장", "박", "동", "수", "상", "댓", "값"]);
    const xs = rows.map((r) => Number(r.attrs.x));
    expect(new Set(xs.slice(0, 5)).size).toBe(1);
    expect(new Set(xs.slice(5)).size).toBe(1);
    expect(xs[0]).toBeLessThan(xs[5]);
    expect(xs[5]).toBeLessThan(plot.x);
    const ys = rows.map((r) => Number(r.attrs.y));
    expect(ys[0]).toBeLessThan(plot.y + theme.fontSize.axisLabel / 2);
    expect(ys[2] - ys[1]).toBeGreaterThan(ys[1] - ys[0]); // subtle word gap
    expect(ys[5]).toBeLessThan(ys[1]); // second column top-aligned beside first
    expect(childEls(n).filter((e) => e.tag === "path")).toHaveLength(1);
    expect(serializeSvg(n)).toContain(theme.hangulGothicFont);
  });

  it("supports plain multi-column vertical labels without forced parentheses (e.g. 세포 1개당 / DNA 상대량)", () => {
    const n = titleNode({
      labelLayout: { orientation: "vertical", align: "top", columns: ["세포 1개당", "DNA 상대량"] },
    });
    const rows = childEls(n).filter((e) => e.tag === "text");
    expect(rows.map(textOf)).toEqual(["세", "포", "1", "개", "당", "D", "N", "A", "상", "대", "량"]);
    expect(childEls(n).filter((e) => e.tag === "path")).toHaveLength(0);
    const xs = rows.map((r) => Number(r.attrs.x));
    expect(xs[0]).toBeLessThan(xs[5]);
  });

  it("supports single-column vertical labels with parenthesized runs (e.g. 빈도(상댓값)) and inline parens", () => {
    const arced = titleNode({
      label: "빈도(상댓값)",
      labelLayout: { orientation: "vertical", align: "top" },
    });
    const rows = childEls(arced).filter((e) => e.tag === "text");
    expect(rows.map(textOf)).toEqual(["빈", "도", "상", "댓", "값"]);
    expect(new Set(rows.map((r) => r.attrs.x)).size).toBe(1);
    expect(Number(rows[2].attrs.y)).toBeGreaterThan(Number(rows[1].attrs.y));
    expect(childEls(arced).filter((e) => e.tag === "path")).toHaveLength(1);

    const inlined = titleNode({
      label: "깊이 (m)",
      labelLayout: { orientation: "vertical", align: "center", parenStyle: "inline" },
    });
    expect(childEls(inlined).filter((e) => e.tag === "text").map(textOf)).toEqual(["깊", "이", "(m)"]);
    expect(childEls(inlined).filter((e) => e.tag === "path")).toHaveLength(0);
  });

  it("keeps a long title beside the axis when only its short adjacent column sits above an origin tick", () => {
    const axis: KiceAxisSpec = {
      label: "심장 박동 수\t(상댓값)",
      labelLayout: { orientation: "vertical", align: "top" },
    };
    const lower = { value: 4.5, label: "0" };
    expect(childEls(titleNode(axis, [lower]))[0].attrs.x).toBe(childEls(titleNode(axis, []))[0].attrs.x);
  });

  it("respects customizable spacing, alignment, fontSize, and offset controls", () => {
    const baseAxis: KiceAxisSpec = {
      label: "심장 박동 수\t(상댓값)",
      labelLayout: { orientation: "vertical", align: "top" },
    };
    const customAxis: KiceAxisSpec = {
      label: "심장 박동 수\t(상댓값)",
      labelLayout: {
        orientation: "vertical",
        align: "center",
        columnGap: 30,
        wordGap: 12,
        gap: 14,
        offset: [-6, 8],
        fontSize: 18,
      },
    };
    const baseRows = childEls(titleNode(baseAxis, [])).filter((e) => e.tag === "text");
    const customRows = childEls(titleNode(customAxis, [])).filter((e) => e.tag === "text");
    expect(Number(customRows[5].attrs.x) - Number(customRows[0].attrs.x)).toBeCloseTo(30, 1);
    expect(Number(customRows[2].attrs.y) - Number(customRows[1].attrs.y)).toBeCloseTo(30, 1); // 18 row + 12 wordGap
    expect(Number(customRows[0].attrs.y)).toBeGreaterThan(Number(baseRows[0].attrs.y));
    expect(customRows[0].attrs["font-size"]).toBe(18);
  });

  it("centers a horizontal unit below horizontal or vertical titles and emits it once", () => {
    const axis: KiceAxisSpec = {
      label: "생성 엔탈피",
      unit: "(kJ/mol)",
      labelLayout: { orientation: "horizontal", align: "top" },
    };
    const [name, unit] = childEls(titleNode(axis));
    expect([textOf(name), textOf(unit)]).toEqual(["생성 엔탈피", "(kJ/mol)"]);
    expect(unit.attrs.x).toBe(name.attrs.x);
    expect(Number(unit.attrs.y)).toBeGreaterThan(Number(name.attrs.y));
    expect(drawY(axis).map(textOf).join().match(/kJ\/mol/g)).toHaveLength(1);
  });

  it("preserves legacy centered vertical stack when labelLayout is omitted", () => {
    const n = titleNode({ label: "깊이(m)" });
    expect(n.attrs.class).toBe("kc-axis-title-vertical");
    const rows = childEls(n);
    expect(rows.map(textOf)).toEqual(["깊", "이", "(m)"]);
    expect(rows[1].attrs.y).toBe(plot.y + plot.h / 2);
  });
});

describe("TeX math & pluggable MathJax / KaTeX / custom renderers", () => {
  it("extracts inline and display TeX delimiters and converts inline TeX cleanly", () => {
    expect(extractTex("$\\frac{E_3}{E_1}$")).toEqual({ tex: "\\frac{E_3}{E_1}", display: false });
    expect(extractTex("$$\\chi$$")).toEqual({ tex: "\\chi", display: true });
    expect(extractTex("$10 to $20")).toBeNull();
    expect(texToKiceInline("\\text{H}_2\\text{O}(l)\\text{의 양(mol)}")).toBe("H_2O(*l*)의 양(mol)");
    expect(texToKiceInline("|\\text{이온의 전하}|")).toBe("∣이온의 전하∣");
    expect(texToKiceInline("Z^*")).toBe("*Z*^{∗}");
  });

  it("renders built-in zero-dep TeX fractions with rich subscripts, Korean text, and vector circled badges", () => {
    const axis: KiceAxisSpec = {
      label: "$\\frac{E_3}{E_1}$",
      labelLayout: { align: "top" },
    };
    const wrap = childEls(titleNode(axis))[0];
    const frac = childEls(wrap)[0];
    const [num, rule, den] = childEls(frac);
    expect(rule.tag).toBe("line");
    expect(rule.attrs.y1).toBe(rule.attrs.y2);
    expect(Number(num.attrs.y)).toBeLessThan(Number(rule.attrs.y1));
    expect(Number(den.attrs.y)).toBeGreaterThan(Number(rule.attrs.y1));
    expect(textOf(num)).toMatch(/𝐸3/);
    expect(textOf(den)).toMatch(/𝐸1/);
    expect(serializeSvg(num)).toContain('dy="');

    // Upper tick shifts the fraction left cleanly and margin reserves space
    const upperTick = { value: 10, label: "15" };
    const shiftedWrap = childEls(titleNode(axis, [upperTick]))[0];
    const txBase = Number(/translate\(([^,]+),/.exec(String(wrap.attrs.transform))?.[1]);
    const txShifted = Number(/translate\(([^,]+),/.exec(String(shiftedWrap.attrs.transform))?.[1]);
    expect(txShifted).toBeLessThan(txBase);
    expect(measureYAxisMargin([upperTick], axis, theme)).toBeGreaterThanOrEqual(plot.x - txShifted);

    // Circled jamo fraction renders native Unicode glyphs in serif font (no synthetic <circle>)
    const jamoAxis: KiceAxisSpec = { label: "$\\frac{㉡}{㉠}$", labelVoice: "gothic", labelLayout: { align: "top" } };
    const jamoNode = titleNode(jamoAxis);
    const jamoSvg = serializeSvg(jamoNode);
    expect(jamoSvg).toContain(">㉡<");
    expect(jamoSvg).toContain(">㉠<");
    expect(jamoSvg).not.toContain("<circle");
    expect(jamoSvg).toContain(theme.hangulSerifFont);

    // Roman numerals stay in serif even when labelVoice is gothic (authentic CSAT print)
    const romanAxis: KiceAxisSpec = { label: "Ⅰ Ⅱ Ⅲ Ⅳ", labelVoice: "gothic", labelLayout: { orientation: "horizontal", align: "top" } };
    const romanSvg = serializeSvg(titleNode(romanAxis));
    expect(romanSvg).toContain(`font-family="${theme.hangulSerifFont}">Ⅰ`);

    // Mixed Hangul + math italic stays BMP italic serif so rasterizers (resvg) never drop Hangul runs
    const mixedAxis: KiceAxisSpec = {
      labelVoice: "gothic",
      labelLayout: { orientation: "horizontal", align: "top", math: "\\frac{\\mathrm{H}_2\\mathrm{O}(l)\\text{의 양(mol)}}{\\mathrm{H}_2\\mathrm{O}(g)\\text{의 양(mol)}}" },
    };
    const mixedSvg = serializeSvg(titleNode(mixedAxis));
    expect(mixedSvg).toContain("의 양(");
    expect(mixedSvg).toMatch(/font-style="italic"[^>]*>l</);

    // Pure math italics use native Unicode Math Italic glyphs WITHOUT CSS font-style="italic" (prevents browser double-slant)
    const pureMathSvg = serializeSvg(richText("*E*_a", { x: 0, y: 0, theme }));
    expect(pureMathSvg).toContain("𝐸");
    expect(pureMathSvg).toContain("𝑎");
    expect(pureMathSvg).not.toContain('font-style="italic"');
    const greekSvg = serializeSvg(richText("*χ*", { x: 0, y: 0, theme }));
    expect(greekSvg).toContain("𝜒");
    expect(greekSvg).not.toContain('font-style="italic"');
    expect(mixedSvg).not.toContain("𝑙");
  });

  it("delegates TeX labels and ticks to a MathJax adapter via createMathJaxRenderer", () => {
    const calls: { tex: string; display?: boolean }[] = [];
    const mathRenderer = createMathJaxRenderer((tex, opts) => {
      calls.push({ tex, display: opts?.display });
      return `<mjx-container><svg width="3ex" height="4ex" viewBox="0 -1000 1500 2000" style="vertical-align: -1ex;"><g fill="currentColor"><path d="M0 0h10"/></g></svg></mjx-container>`;
    });

    const { svg } = renderKiceChart(
      {
        type: "kice-bar",
        frame: "axes",
        categories: ["A", "B"],
        series: [{ label: "ratio", values: [2, 5] }],
        yAxis: {
          label: "$\\frac{E_3}{E_1}$",
          labelLayout: { align: "top" },
          domain: [0, 6],
          ticks: [0, { value: 5, label: "$\\frac{5}{2}$" }],
        },
        legend: { position: "none" },
      },
      { mathRenderer },
    );

    expect(calls.map((c) => c.tex)).toContain("\\frac{E_3}{E_1}");
    expect(calls.map((c) => c.tex)).toContain("\\frac{5}{2}");
    expect(svg).toContain('viewBox="0 -1000 1500 2000"');
    expect(svg).toContain(`fill="${theme.ink}"`);
    expect(svg).not.toContain("currentColor");
    expect(svg).not.toContain("<mjx-container");
  });

  it("delegates TeX labels to a KaTeX adapter via createKatexRenderer with foreignObject sizing", () => {
    const fakeKatex = {
      renderToString: (tex: string, opts?: { displayMode?: boolean }) =>
        `<span class="katex" data-display="${String(opts?.displayMode)}">${tex}</span>`,
    };
    const mathRenderer = createKatexRenderer(fakeKatex, {
      padding: 2,
      measure: () => ({ width: 48, height: 32, baseline: 16 }),
    });

    const { svg } = renderKiceChart(
      {
        type: "kice-bar",
        frame: "axes",
        categories: ["X", "Y"],
        series: [{ label: "s", values: [1, 3] }],
        yAxis: {
          labelLayout: { align: "top", math: "\\frac{\\text{이온 반지름}}{|\\text{이온의 전하}|}" },
          domain: [0, 4],
          ticks: [0],
        },
        legend: { position: "none" },
      },
      { mathRenderer },
    );

    expect(svg).toContain('<foreignObject class="kc-katex" x="0" y="0" width="52" height="36">');
    expect(svg).toContain('class="katex" data-display="true"');
  });

  it("supports TeX math on numeric X-axis titles and custom mathRenderer fallback to built-in when returning null", () => {
    const partialMath: KiceMathRenderer = (tex) =>
      tex === "\\custom" ? { node: el("rect", { class: "kc-custom-math", width: 20, height: 10 }), width: 20, height: 10 } : null;
    const activeTheme: KiceTheme = { ...theme, mathRenderer: partialMath };

    const xNodes = renderNumericXAxis({
      scale: scaleLinear([0, 10], [plot.x, plot.x + plot.w]),
      ticks: [{ value: 0, label: "0" }, { value: 10, label: "10" }],
      axis: { label: "$\\custom$" },
      plot,
      frame: "axes",
      theme: activeTheme,
      defs: new DefsRegistry(),
    }).axis;
    expect(xNodes.map(serializeSvg).join("")).toContain("kc-custom-math");

    // Returning null falls back to built-in TeX fraction renderer
    const ySvg = serializeSvg(titleNode({ label: "$\\frac{a}{b}$", labelLayout: { align: "top" } }, [origin], activeTheme));
    expect(ySvg).toContain("kc-math-fraction");
  });

  it("supports full axis title customization via axisTitleRenderer hook and per-axis labelLayout.render", () => {
    const customHook: KiceAxisTitleRenderer = ({ axis }) => ({
      width: 40,
      height: 20,
      boxes: [{ x: -20, y: 0, w: 40, h: 20 }],
      render: (cx, top) => el("g", { class: "kc-custom-title", "data-label": axis.label ?? "" }, el("rect", { x: cx - 20, y: top, width: 40, height: 20 })),
    });

    const { svg } = renderKiceChart(
      {
        type: "kice-bar",
        frame: "axes",
        categories: ["A", "B"],
        series: [{ label: "s", values: [2, 4] }],
        yAxis: { label: "custom-y", domain: [0, 5], ticks: [0] },
        legend: { position: "none" },
      },
      { axisTitleRenderer: customHook },
    );
    expect(svg).toContain('class="kc-custom-title" data-label="custom-y"');

    // Per-axis render override takes precedence
    const perAxis = drawY({
      label: "local",
      labelLayout: {
        render: () => ({
          width: 30,
          height: 12,
          boxes: [{ x: -15, y: 0, w: 30, h: 12 }],
          render: (cx, top) => el("g", { class: "kc-per-axis-title" }, el("circle", { cx, cy: top + 6, r: 5 })),
        }),
      },
    });
    expect(perAxis.map(serializeSvg).join("")).toContain("kc-per-axis-title");
  });

  it("keeps KICE_MATH_FONT valid unquoted CSS identifiers and applies unified textScaleX (장평) while keeping circled glyphs circular", () => {
    // Unquoted integer tokens (e.g. "LM Roman 10") invalidate the entire CSS font-family declaration in browsers.
    for (const family of KICE_MATH_FONT.split(",").map((s) => s.trim())) {
      expect(family).not.toMatch(/(?:^|\s)\d/);
    }
    const num = richText("150", { x: 40, y: 20, anchor: "end", theme });
    expect(num.attrs.transform).toBe("translate(40, 20) scale(0.92, 1) translate(-40, -20)");
    const ko = richText("생성 엔탈피", { x: 40, y: 20, anchor: "middle", theme });
    expect(ko.attrs.transform).toBe("translate(40, 20) scale(0.92, 1) translate(-40, -20)");
    const unscaled = richText("150", { x: 40, y: 20, anchor: "end", theme: { ...theme, textScaleX: 1 } });
    expect(unscaled.attrs.transform).toBeUndefined();
    const circled = richText("㉠", { x: 40, y: 20, anchor: "middle", theme });
    expect(circled.attrs.transform).toBeUndefined();
  });

  it("renders 2x axis arrowhead markers by default and respects theme.axisArrowScale", () => {
    const { svg } = renderKiceChart({
      type: "kice-bar",
      frame: "axes",
      categories: ["A"],
      series: [{ label: "s", values: [5] }],
      yAxis: { domain: [0, 10], ticks: [0] },
      legend: { position: "none" },
    });
    expect(svg).toContain('id="kc-axis-arrow"');
    expect(svg).toContain('markerWidth="19.6" markerHeight="15.2"');

    const { svg: customSvg } = renderKiceChart({
      type: "kice-bar",
      frame: "axes",
      categories: ["A"],
      series: [{ label: "s", values: [5] }],
      yAxis: { domain: [0, 10], ticks: [0] },
      legend: { position: "none" },
      theme: { axisArrowScale: 1.5 },
    });
    expect(customSvg).toContain('markerWidth="14.7" markerHeight="11.4"');
  });

  it("clamps wide left Y-axis units inside the viewBox, formats thousands on bar labels, and defaults (나) titles to serif over the plot", () => {
    expect(formatKiceNumber(3000, undefined, true)).toBe("3,000");
    expect(formatKiceNumber(-12500.5, 1, true)).toBe("−12,500.5");

    const { svg, node } = renderKiceChart({
      type: "kice-bar",
      width: 248,
      height: 268,
      frame: "axes",
      title: "(나)",
      plotRect: { x: 54, y: 90, w: 180, h: 149 },
      categories: ["2010년", "2020년"],
      series: [{ label: "s", values: [3000, 3500] }],
      showValues: true,
      yAxis: {
        domain: [0, 5000],
        ticks: [{ value: 0, label: "0" }, { value: 5000, label: "5,000" }],
        unit: "(단위: 달러)",
        arrow: false,
      },
      legend: { position: "none" },
    });
    // Wide unit clamps to x=4 start-anchored instead of clipping left of x=0
    expect(svg).toMatch(/<text x="4"[^>]*text-anchor="start"[^>]*>.*\(단위: 달러\)/);
    // Auto bar data labels inherit thousands commas from tick formatting
    expect(svg).toContain(">3,000<");
    expect(svg).toContain(">3,500<");
    // Parenthesized panel title (나) centers on plot (54 + 180/2 = 144) in serif
    const titleEl = node.children.filter(isSvgElement).find((c) => c.tag === "text" && textOf(c) === "(나)");
    expect(titleEl?.attrs.x).toBe(144);
    expect(serializeSvg(titleEl!)).toContain(theme.hangulSerifFont);
  });
});
