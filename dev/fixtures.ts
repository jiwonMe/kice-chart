import type { KiceChartSpec } from "kice-chart";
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
} from "../packages/kice-chart/test/fixtures";
import {
  areaMassFixture,
  contourTransportFixture,
  elevationZoneFixture,
  energyBandFixture,
  energyLevelFixture,
  numberLineFixture,
  phaseDiagramFixture,
  polarityStripFixture,
  polarRiverFixture,
  reactionPathFixture,
  spectrumFixture,
  ternaryCubeFixture,
  treemapResourcesFixture,
  tsDiagramFixture,
  windBarbFixture,
} from "../packages/kice-chart/test/fixtures-phase2";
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
} from "../packages/kice-chart/test/fixtures-phase3";

export interface FixtureCatalogEntry {
  id: string;
  title: string;
  subject: string;
  sourceId: string;
  spec: KiceChartSpec;
}

export const ALL_TYPE_FIXTURES: FixtureCatalogEntry[] = [
  { id: "fixture-01-climate-diff", title: "막대·선 복합 그래프", subject: "한국지리", sourceId: "2026-SEP-hangukji-Q12-F01", spec: climateDiffFixture },
  { id: "fixture-02-crop-stacked", title: "누적 막대·구성비 띠", subject: "한국지리", sourceId: "2023-JUN-hangukji-Q13-F01", spec: cropStackedBarFixture },
  { id: "fixture-03-chem-ph-bar", title: "범주 비교 막대", subject: "화학Ⅰ", sourceId: "2027-CSAT-chem1-Q16-F01", spec: chemPhBarFixture },
  { id: "fixture-04-chem-line", title: "시계열·계열 비교선", subject: "화학Ⅱ", sourceId: "2027-CSAT-chem2-Q19-F02", spec: chemLineFixture },
  { id: "fixture-05-ocean-depth", title: "고도·수심별 연직 분포선", subject: "지구과학Ⅰ", sourceId: "2023-JUN-earth1-Q05-F01", spec: oceanDepthProfileFixture },
  { id: "fixture-06-climate-bubble", title: "크기 기호 산점도", subject: "한국지리", sourceId: "2026-CSAT-hangukji-Q09-F01", spec: climateBubbleFixture },
  { id: "fixture-07-population-pyramid", title: "좌우 대칭 막대·인구 피라미드", subject: "세계지리", sourceId: "2026-SEP-segyeji-Q10-F01", spec: populationPyramidFixture },
  { id: "fixture-08-geology-dual-pie", title: "구성비 원·이중 원그래프", subject: "지구과학Ⅱ", sourceId: "2027-CSAT-earth2-Q10-F02", spec: geologyDualPieFixture },
  { id: "fixture-09-urbanization-panel", title: "이종 그래프 병렬 패널", subject: "세계지리", sourceId: "2023-JUN-segyeji-Q19-F01", spec: urbanizationPanelFixture },
  { id: "fixture-10-phase-diagram", title: "상평형·상 경계", subject: "화학Ⅱ", sourceId: "2027-CSAT-chem2-Q10-F01", spec: phaseDiagramFixture },
  { id: "fixture-11-energy-level", title: "에너지 준위·전이", subject: "물리학Ⅰ", sourceId: "2027-CSAT-physics1-Q04-F01", spec: energyLevelFixture },
  { id: "fixture-12-polar-river", title: "방사축·극좌표 그래프", subject: "한국지리", sourceId: "2027-CSAT-hangukji-Q18-F02", spec: polarRiverFixture },
  { id: "fixture-13-contour-transport", title: "변수 평면의 등치선", subject: "지구과학Ⅰ", sourceId: "2027-CSAT-earth1-Q13-F01", spec: contourTransportFixture },
  { id: "fixture-14-ts-diagram", title: "수온·염분도", subject: "지구과학Ⅰ", sourceId: "2023-SEP-earth1-Q03-F01", spec: tsDiagramFixture },
  { id: "fixture-15-wind-barb", title: "풍향·풍속 관측 시계열", subject: "지구과학Ⅰ", sourceId: "2023-JUN-earth1-Q08-F02", spec: windBarbFixture },
  { id: "fixture-16-spectrum", title: "스펙트럼선 위치", subject: "물리학Ⅰ", sourceId: "2023-JUN-physics1-Q07-F02", spec: spectrumFixture },
  { id: "fixture-17-number-line", title: "단일 수치축·구간 표지", subject: "물리학Ⅰ", sourceId: "2023-JUN-physics1-Q03-F01", spec: numberLineFixture },
  { id: "fixture-18-reaction-path", title: "반응 경로·에너지 장벽", subject: "화학Ⅱ", sourceId: "2023-CSAT-chem2-Q03-F01", spec: reactionPathFixture },
  { id: "fixture-19-ternary-cube", title: "입체 좌표·세 지표 비교", subject: "한국지리", sourceId: "2023-JUN-hangukji-Q02-F01", spec: ternaryCubeFixture },
  { id: "fixture-20-area-mass", title: "누적 면적 그래프", subject: "지구과학Ⅰ", sourceId: "2026-JUN-earth1-Q13-F01", spec: areaMassFixture },
  { id: "fixture-21-energy-band", title: "에너지띠·띠 간격", subject: "물리학Ⅰ", sourceId: "2023-JUN-physics1-Q05-F01", spec: energyBandFixture },
  { id: "fixture-22-elevation-zone", title: "단면 위 고도별 분포대", subject: "생명과학Ⅰ", sourceId: "2026-JUN-biology1-Q20-F01", spec: elevationZoneFixture },
  { id: "fixture-23-treemap-resources", title: "비례 면적 분할도", subject: "세계지리", sourceId: "2024-CSAT-segyeji-Q18-F01", spec: treemapResourcesFixture },
  { id: "fixture-24-polarity-strip", title: "연령축 줄무늬 구간", subject: "지구과학Ⅰ", sourceId: "2026-JUN-earth1-Q09-F01", spec: polarityStripFixture },
  { id: "fixture-25-step-momentum", title: "계단형 상태 변화", subject: "물리학Ⅰ", sourceId: "2027-CSAT-physics1-Q14-F02", spec: stepMomentumFixture },
  { id: "fixture-26-piecewise-motion", title: "구간별 직선·운동 그래프", subject: "물리학Ⅱ", sourceId: "2027-CSAT-physics2-Q06-F02", spec: piecewiseMotionFixture },
  { id: "fixture-27-magnetic-field", title: "두 변수의 함수·관계 곡선", subject: "물리학Ⅱ", sourceId: "2023-JUN-physics2-Q16-F02", spec: magneticFieldLineFixture },
  { id: "fixture-28-hr-evolution", title: "두 변수 좌표의 변화 경로", subject: "지구과학Ⅰ", sourceId: "2023-JUN-earth1-Q15-F01", spec: hrEvolutionPathFixture },
  { id: "fixture-29-north-korea-table", title: "막대·표 병렬 패널", subject: "한국지리", sourceId: "2023-SEP-hangukji-Q06-F01", spec: northKoreaBarTableFixture },
  { id: "fixture-30-category-dot", title: "범주별 점 비교", subject: "사회·문화", sourceId: "2026-JUN-sahoe-Q07-F01", spec: categoryDotCompareFixture },
  { id: "fixture-31-absorption-spectrum", title: "분광 세기·파장 곡선", subject: "생명과학Ⅱ", sourceId: "2023-JUN-biology2-Q17-F02", spec: absorptionSpectrumFixture },
  { id: "fixture-32-pv-cycle", title: "상태 경로·순환선", subject: "물리학Ⅰ", sourceId: "2027-CSAT-physics1-Q06-F01", spec: pvCycleFixture },
  { id: "fixture-33-magma-melting", title: "좌표 평면의 범위·영역", subject: "지구과학Ⅰ", sourceId: "2023-JUN-earth1-Q13-F01", spec: magmaMeltingFixture },
  { id: "fixture-34-wave-curve", title: "파형·주기 곡선", subject: "물리학Ⅰ", sourceId: "2023-JUN-physics1-Q10-F01", spec: waveCurveFixture },
];
