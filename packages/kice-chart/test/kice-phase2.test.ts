import { describe, expect, it } from "vitest";
import { KICE_CHART_TYPES, KICE_TAXONOMY, renderKiceSvg, seawaterSigmaT, validateKiceSpec } from "../src/index";
import {
  areaMassFixture,
  contourTransportFixture,
  elevationZoneFixture,
  energyBandFixture,
  energyLevelFixture,
  numberLineFixture,
  phaseDiagramFixture,
  polarRiverFixture,
  polarityStripFixture,
  reactionPathFixture,
  spectrumFixture,
  ternaryCubeFixture,
  treemapResourcesFixture,
  tsDiagramFixture,
  windBarbFixture,
} from "./fixtures-phase2";

const plainText = (svg: string) => svg.replace(/<[^>]+>/g, "");

describe("kice-chart Phase 2 coverage & physics helpers", () => {
  it("implements 100% (35/35) of KICE reference categories", () => {
    expect(KICE_TAXONOMY).toHaveLength(35);
    expect(KICE_TAXONOMY.every((c) => c.status === "implemented")).toBe(true);
    expect(KICE_CHART_TYPES).toHaveLength(23);
  });

  it("computes physically accurate UNESCO EOS-80 seawater sigma-t", () => {
    // At S=35 psu, T=0°C -> sigma_t ≈ 28.13 kg/m³
    expect(seawaterSigmaT(35, 0)).toBeCloseTo(28.13, 1);
    // At S=35 psu, T=20°C -> sigma_t ≈ 24.76 kg/m³
    expect(seawaterSigmaT(35, 20)).toBeCloseTo(24.76, 1);
  });

  it("validates and renders all 15 specialized KICE chart fixtures", () => {
    const all = [
      ["phase", phaseDiagramFixture, "고체"],
      ["energyLevel", energyLevelFixture, "에너지"],
      ["polar", polarRiverFixture, "범람원"],
      ["contour", contourTransportFixture, "시간(월)"],
      ["tsDiagram", tsDiagramFixture, "등밀도선"],
      ["windBarb", windBarbFixture, "05 시"],
      ["spectrum", spectrumFixture, "파장(nm)"],
      ["numberLine", numberLineFixture, "가시광선"],
      ["reactionPath", reactionPathFixture, "엔탈피"],
      ["ternaryCube", ternaryCubeFixture, "건물 평균 층수"],
      ["areaMass", areaMassFixture, "시간"],
      ["energyBand", energyBandFixture, "전도띠"],
      ["elevationZone", elevationZoneFixture, "활엽수림"],
      ["treemap", treemapResourcesFixture, "사우디아라비아"],
      ["polarityStrip", polarityStripFixture, "거리(km)"],
    ] as const;

    for (const [name, spec, expectedText] of all) {
      const v = validateKiceSpec(spec);
      expect(v.valid, `${name}: ${JSON.stringify(v.errors)}`).toBe(true);
      const svg = renderKiceSvg(spec);
      expect(svg, name).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
      expect(plainText(svg), name).toContain(expectedText);
    }
  });
});
