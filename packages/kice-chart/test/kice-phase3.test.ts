import { describe, expect, it } from "vitest";
import { KICE_CHART_TYPES, renderKiceSvg, validateKiceSpec } from "../src/index";
import {
  absorptionSpectrumFixture,
  categoryDotCompareFixture,
  hrEvolutionPathFixture,
  magmaMeltingFixture,
  magneticFieldLineFixture,
  northKoreaBarTableFixture,
  piecewiseMotionFixture,
  pvCycleFixture,
  stepMomentumFixture,
  waveCurveFixture,
} from "./fixtures-phase3";

const plainText = (svg: string) => svg.replace(/<[^>]+>/g, "");

describe("kice-chart Phase 3 remaining reference categories (35/35 complete)", () => {
  it("supports all 23 chart types including kice-table", () => {
    expect(KICE_CHART_TYPES).toContain("kice-table");
    expect(KICE_CHART_TYPES).toHaveLength(23);
  });

  it("validates and renders all 10 remaining reference fixtures cleanly", () => {
    const all = [
      ["stepMomentum", stepMomentumFixture, "운동량"],
      ["piecewiseMotion", piecewiseMotionFixture, "(나)"],
      ["magneticField", magneticFieldLineFixture, "자기장"],
      ["hrEvolution", hrEvolutionPathFixture, "주계열"],
      ["northKoreaBarTable", northKoreaBarTableFixture, "경도"],
      ["categoryDotCompare", categoryDotCompareFixture, "연평균 임금"],
      ["absorptionSpectrum", absorptionSpectrumFixture, "파장(nm)"],
      ["pvCycle", pvCycleFixture, "부피"],
      ["magmaMelting", magmaMeltingFixture, "지하"],
      ["waveCurve", waveCurveFixture, "진행 방향"],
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
