/**
 * Complete 35/35 taxonomy mapping of all KICE exam chart categories from
 * `references/01_데이터·함수·통계 그래프/폴더_안내.md` to `kice-chart` types
 * and generic upstream `ztd-charts` PR candidates.
 */

export interface KiceCategoryMapping {
  /** Folder name in references/01_데이터·함수·통계 그래프 */
  categoryKo: string;
  /** Reference image count (대표 + 부도구) */
  referenceCount: number;
  /** Target chart type in kice-chart */
  chartType: string;
  /** Implementation status */
  status: "implemented" | "planned";
  /** Whether a generic version of this feature/chart is a PR candidate for upstream ztd-charts */
  upstreamPrCandidate?: string;
}

export const KICE_TAXONOMY: readonly KiceCategoryMapping[] = [
  { categoryKo: "시계열·계열 비교선", referenceCount: 196, chartType: "kice-line", status: "implemented", upstreamPrCandidate: "printTheme + direct curve labels + drop-lines" },
  { categoryKo: "두 변수의 함수·관계 곡선", referenceCount: 147, chartType: "kice-line", status: "implemented", upstreamPrCandidate: "arrow-axis frame + symbolic tick labels" },
  { categoryKo: "범주 비교 막대", referenceCount: 101, chartType: "kice-bar", status: "implemented", upstreamPrCandidate: "SVG hatch/pattern fills + crisp bar outlines" },
  { categoryKo: "산점도·좌표 표지", referenceCount: 96, chartType: "kice-scatter", status: "implemented", upstreamPrCandidate: "inverted Y-axis + leader callouts" },
  { categoryKo: "파형·주기 곡선", referenceCount: 65, chartType: "kice-line", status: "implemented" },
  { categoryKo: "누적 막대·구성비 띠", referenceCount: 54, chartType: "kice-bar", status: "implemented", upstreamPrCandidate: "B&W pattern fills for stacked bars" },
  { categoryKo: "구간별 직선·운동 그래프", referenceCount: 49, chartType: "kice-line", status: "implemented" },
  { categoryKo: "계단형 상태 변화", referenceCount: 39, chartType: "kice-line", status: "implemented", upstreamPrCandidate: "step-after / step-before curve mode in LineChart" },
  { categoryKo: "구성비 원·도넛 그래프", referenceCount: 34, chartType: "kice-pie", status: "implemented", upstreamPrCandidate: "dual-ring pie + pattern fills" },
  { categoryKo: "고도·수심별 연직 분포선", referenceCount: 27, chartType: "kice-line", status: "implemented", upstreamPrCandidate: "top X-axis + reversed Y-axis" },
  { categoryKo: "상태 경로·순환선", referenceCount: 16, chartType: "kice-scatter", status: "implemented" },
  { categoryKo: "상평형·상 경계", referenceCount: 16, chartType: "kice-phase", status: "implemented" },
  { categoryKo: "에너지 준위·전이", referenceCount: 13, chartType: "kice-energy-level", status: "implemented" },
  { categoryKo: "막대·점 복합 그래프", referenceCount: 12, chartType: "kice-combo", status: "implemented", upstreamPrCandidate: "dual Y-axis combo (y2) in BarChart" },
  { categoryKo: "좌표 평면의 범위·영역", referenceCount: 10, chartType: "kice-line", status: "implemented" },
  { categoryKo: "두 변수 좌표의 변화 경로", referenceCount: 9, chartType: "kice-scatter", status: "implemented", upstreamPrCandidate: "connected scatter with directional arrows" },
  { categoryKo: "방사축·극좌표 그래프", referenceCount: 9, chartType: "kice-polar", status: "implemented", upstreamPrCandidate: "polar / radar print style" },
  { categoryKo: "변수 평면의 등치선", referenceCount: 9, chartType: "kice-contour", status: "implemented", upstreamPrCandidate: "Marching Squares contour chart" },
  { categoryKo: "수온·염분도", referenceCount: 9, chartType: "kice-ts-diagram", status: "implemented" },
  { categoryKo: "풍향·풍속 관측 시계열", referenceCount: 9, chartType: "kice-wind-barb", status: "implemented" },
  { categoryKo: "분광 세기·파장 곡선", referenceCount: 8, chartType: "kice-line", status: "implemented" },
  { categoryKo: "스펙트럼선 위치", referenceCount: 8, chartType: "kice-spectrum", status: "implemented" },
  { categoryKo: "단일 수치축·구간 표지", referenceCount: 7, chartType: "kice-number-line", status: "implemented" },
  { categoryKo: "이종 그래프 병렬 패널", referenceCount: 7, chartType: "kice-panel", status: "implemented" },
  { categoryKo: "막대·선 복합 그래프", referenceCount: 6, chartType: "kice-combo", status: "implemented", upstreamPrCandidate: "dual Y-axis bar+line combo" },
  { categoryKo: "범주별 점 비교", referenceCount: 5, chartType: "kice-combo", status: "implemented" },
  { categoryKo: "반응 경로·에너지 장벽", referenceCount: 4, chartType: "kice-reaction-path", status: "implemented" },
  { categoryKo: "입체 좌표·세 지표 비교", referenceCount: 4, chartType: "kice-ternary", status: "implemented", upstreamPrCandidate: "ternary plot" },
  { categoryKo: "누적 면적 그래프", referenceCount: 3, chartType: "kice-area", status: "implemented", upstreamPrCandidate: "pattern fills in AreaChart" },
  { categoryKo: "에너지띠·띠 간격", referenceCount: 3, chartType: "kice-energy-band", status: "implemented" },
  { categoryKo: "크기 기호 산점도", referenceCount: 3, chartType: "kice-scatter", status: "implemented", upstreamPrCandidate: "nested concentric circle size legend in BubbleChart" },
  { categoryKo: "단면 위 고도별 분포대", referenceCount: 2, chartType: "kice-elevation-zone", status: "implemented" },
  { categoryKo: "비례 면적 분할도", referenceCount: 2, chartType: "kice-treemap", status: "implemented", upstreamPrCandidate: "B&W pattern fills in Treemap" },
  { categoryKo: "연령축 줄무늬 구간", referenceCount: 2, chartType: "kice-polarity-strip", status: "implemented" },
  { categoryKo: "좌우 대칭 막대·인구 피라미드", referenceCount: 2, chartType: "kice-pyramid", status: "implemented", upstreamPrCandidate: "symmetric population pyramid axis mode" },
];
