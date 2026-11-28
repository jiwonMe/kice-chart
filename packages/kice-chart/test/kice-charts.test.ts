import { describe, expect, it } from "vitest";
import {
  KICE_TAXONOMY,
  kicePrintTheme,
  kiceGothicTheme,
  renderKiceChart,
  renderKiceSvg,
  validateKiceSpec,
  formatKiceNumber,
  splitVerticalStackLines,
} from "../src/index";
import { kiceZtdTheme } from "../src/ztd";
import {
  chemLineFixture,
  chemPhBarFixture,
  climateBubbleFixture,
  climateDiffFixture,
  cropStackedBarFixture,
  geologyDualPieFixture,
  oceanDepthProfileFixture,
  populationPyramidFixture,
  urbanizationPanelFixture,
} from "./fixtures";

describe("kice-chart core utilities", () => {
  it("formats negative numbers with typographic minus sign (−)", () => {
    expect(formatKiceNumber(-10)).toBe("−10");
    expect(formatKiceNumber(-0)).toBe("0");
    expect(formatKiceNumber(1.5, 1)).toBe("1.5");
  });

  it("splits Korean vertical-stacked axis labels while keeping units intact", () => {
    expect(splitVerticalStackLines("기온 차이")).toEqual(["기", "온", "차", "이"]);
    expect(splitVerticalStackLines("깊이 (m)")).toEqual(["깊", "이", "(m)"]);
    expect(splitVerticalStackLines("겉보기\n등급\n(m_V)")).toEqual(["겉보기", "등급", "(m_V)"]);
  });

  it("defaults Hangul to gothic while keeping (가)~(하), (ㄱ)~(ㅎ), circled symbols, and Roman numerals in serif", () => {
    const svg = renderKiceSvg({
      type: "kice-line",
      title: "〈국가별 (가), (나) 변화〉",
      series: [{ label: "속도", points: [[0, 1], [1, 2]] }],
      xAxis: { label: "시간(초)", ticks: [{ value: 1, label: "(ㄱ)" }] },
      yAxis: { label: "속도" },
    });
    expect(svg).toContain(`font-family="${kicePrintTheme.hangulGothicFont}"`);
    expect(svg).toContain(`font-family="${kicePrintTheme.hangulSerifFont}">(가)`);
    expect(svg).toContain(`font-family="${kicePrintTheme.hangulSerifFont}">(나)`);
    expect(svg).toContain(`font-family="${kicePrintTheme.hangulSerifFont}">(ㄱ)`);
    expect(svg).toContain(`>시간(초)</tspan>`);
  });

  it("provides sharp print themes and ztd-charts theme bridge", () => {
    expect(kicePrintTheme.radius).toBe(0);
    expect(kicePrintTheme.radiusMark).toBe(0);
    expect(kicePrintTheme.defaultVoice).toBe("gothic");
    expect(kiceGothicTheme.name).toBe("kice-gothic");
    expect(kiceZtdTheme.radius).toBe(0);
    expect(kiceZtdTheme.bg).toBe("#FFFFFF");
    expect(kiceZtdTheme.ink).toBe("#111111");
  });

  it("covers all 35 reference categories in KICE_TAXONOMY", () => {
    expect(KICE_TAXONOMY).toHaveLength(35);
    const implementedRefs = KICE_TAXONOMY.filter((c) => c.status === "implemented").reduce((a, b) => a + b.referenceCount, 0);
    const totalRefs = KICE_TAXONOMY.reduce((a, b) => a + b.referenceCount, 0);
    expect(implementedRefs / totalRefs).toBeGreaterThan(0.8);
  });
});

describe("kice-chart validation", () => {
  it("accepts all 9 real KICE reference fixtures", () => {
    for (const spec of [
      climateDiffFixture,
      cropStackedBarFixture,
      chemPhBarFixture,
      chemLineFixture,
      oceanDepthProfileFixture,
      climateBubbleFixture,
      populationPyramidFixture,
      geologyDualPieFixture,
      urbanizationPanelFixture,
    ]) {
      const res = validateKiceSpec(spec);
      expect(res.valid, JSON.stringify(res.errors)).toBe(true);
    }
  });

  it("rejects invalid chart types and empty series", () => {
    expect(validateKiceSpec({ type: "unknown" }).valid).toBe(false);
    expect(validateKiceSpec({ type: "kice-bar", categories: [], series: [] }).valid).toBe(false);
    expect(() => renderKiceSvg({ type: "kice-pie", slices: [] })).toThrow(/Invalid KICE chart spec/);
  });
});

const plainText = (svg: string) => svg.replace(/<[^>]+>/g, "");

describe("kice-chart print SVG rendering", () => {
  it("renders dual-axis climate combo chart (kice-combo)", () => {
    const { svg, width, height } = renderKiceChart(climateDiffFixture);
    const txt = plainText(svg);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(width).toBe(540);
    expect(height).toBe(286);
    expect(txt).toContain("(℃)");
    expect(txt).toContain("(mm)");
    expect(txt).toContain("−250");
    expect(txt).toContain("(기상청)");
    expect(svg).toContain("kc-legend");
  });

  it("renders horizontal stacked bar with diagonal SVG hatch pattern (kice-bar)", () => {
    const svg = renderKiceSvg(cropStackedBarFixture);
    const txt = plainText(svg);
    expect(svg).toContain("<pattern");
    expect(svg).toContain("pat-hatch-45");
    expect(txt).toContain("〈작물별 재배 면적〉");
    expect(txt).toContain("(천 ha)");
    expect(txt).toContain("(통계청)");
  });

  it("renders arrow-axis bar with italic math ticks and drop-lines (kice-bar)", () => {
    const svg = renderKiceSvg(chemPhBarFixture);
    const txt = plainText(svg);
    expect(svg).toContain("marker-end");
    expect(txt).toContain("𝑎");
    expect(txt).toContain("(가)");
    expect(txt).toContain("(다)");
  });

  it("renders smooth comparison curves with direct labels and drop-lines (kice-line)", () => {
    const svg = renderKiceSvg(chemLineFixture);
    const txt = plainText(svg);
    expect(txt).toContain("Ⅱ");
    expect(txt).toContain("Ⅰ");
    expect(txt).toContain("반응 시간");
    expect(txt).toContain("(나)");
  });

  it("renders ocean depth profile with top X-axis and reversed Y-axis (kice-line)", () => {
    const svg = renderKiceSvg(oceanDepthProfileFixture);
    const txt = plainText(svg);
    expect(txt).toContain("수온(℃)");
    expect(txt).toContain("200");
    expect(svg).toContain('stroke-dasharray="5 3"');
  });

  it("renders bubble scatter plot with nested concentric size legend (kice-scatter)", () => {
    const svg = renderKiceSvg(climateBubbleFixture);
    const txt = plainText(svg);
    expect(svg).toContain("kc-size-legend");
    expect(txt).toContain("호우 일수(일)");
    expect(txt).toContain("한파 일수");
    expect(txt).toContain("(기상청)");
  });

  it("renders 3 side-by-side population pyramids (kice-pyramid)", () => {
    const svg = renderKiceSvg(populationPyramidFixture);
    const txt = plainText(svg);
    expect(svg.match(/kc-pyramid-panel/g)?.length).toBe(3);
    expect(txt).toContain("남");
    expect(txt).toContain("여");
    expect(txt).toContain("85세 이상");
  });

  it("renders concentric dual-ring pie chart with circled jamo badges and unit box (kice-pie)", () => {
    const svg = renderKiceSvg(geologyDualPieFixture);
    const txt = plainText(svg);
    expect(svg.match(/kc-circled-jamo/g)?.length).toBe(3);
    expect(txt).toContain("시생 누대");
    expect(txt).toContain("34.8");
    expect(txt).toContain("단위: %");
    expect(txt).toContain("(나)");
  });

  it("renders heterogeneous multi-panel composition sharing one <defs> (kice-panel)", () => {
    const svg = renderKiceSvg(urbanizationPanelFixture);
    const txt = plainText(svg);
    expect(txt).toContain("〈1960년과 2015년의 도시화율〉");
    expect(txt).toContain("〈도시 및 촌락 인구 증가율〉");
    expect(txt).toContain("2010~2015년 기준임.");
    expect(svg.match(/<svg /g)?.length).toBe(1);
  });
});
