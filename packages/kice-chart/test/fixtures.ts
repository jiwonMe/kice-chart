import type { KiceChartSpec } from "../src/index";

/** 1. 막대·선 복합 그래프 — 한국지리 2026-SEP-Q12-F01 (733x388, 1.89:1) */
export const climateDiffFixture: KiceChartSpec = {
  type: "kice-combo",
  width: 540,
  height: 286,
  categories: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  bars: [
    {
      label: "강수량",
      axis: "y2",
      fill: "solid-light",
      values: [102, 66, 40, 22, 7, -8, -220, -136, 32, 50, 75, 110],
    },
  ],
  lines: [
    {
      label: "기온",
      axis: "y",
      marker: "square",
      values: [6.5, 4.2, 1.4, -0.1, -1.1, -2.5, -1.8, -0.9, 0.8, 3.4, 5.3, 6.9],
    },
  ],
  xAxis: { unit: "(월)" },
  yAxis: { label: "기온 차이", labelVoice: "gothic", unit: "(℃)", domain: [-10, 8], step: 2 },
  y2Axis: { label: "강수량 차이", labelVoice: "gothic", unit: "(mm)", domain: [-250, 200], step: 50 },
  legend: { position: "bottom-right", framed: true, swatchStyle: "wide", inset: 5, voice: "gothic" },
  footnotes: ["* 기후 값 차이 = A 지역의 기후 값 − B 지역의 기후 값", "** 1991~2020년의 평년값임."],
  footnoteVoice: "gothic",
  source: "(기상청)",
};

/** 2. 누적 막대·구성비 띠 — 한국지리 2023-JUN-Q13-F01 (695x332, 2.09:1) */
export const cropStackedBarFixture: KiceChartSpec = {
  type: "kice-bar",
  width: 520,
  height: 252,
  orientation: "horizontal",
  layout: "stacked",
  title: "〈작물별 재배 면적〉",
  titleVoice: "gothic",
  categories: ["경북", "전남", "경기"],
  series: [
    { label: "벼", values: [97, 156, 75], fill: "solid-mid" },
    { label: "A", values: [2, 18, 0], fill: "solid-dark" },
    { label: "B", values: [54, 17, 8], fill: "hatch-45" },
    { label: "C", values: [38, 45, 25], fill: "solid-white" },
  ],
  xAxis: { domain: [0, 250], step: 50, grid: true, unit: "(천 ha)" },
  yAxis: { labelVoice: "gothic" },
  legend: { position: "bottom", layout: "row", framed: true, swatchStyle: "square", voice: "gothic" },
  leftNote: "(2020)",
  source: "(통계청)",
};

/** 3. 범주 비교 막대 — 화학Ⅰ 2027-CSAT-Q16-F01 (498x228, 2.18:1) */
export const chemPhBarFixture: KiceChartSpec = {
  type: "kice-bar",
  width: 360,
  height: 168,
  frame: "axes",
  barWidthRatio: 0.72,
  theme: {
    fontSize: {
      title: 16,
      axisLabel: 16,
      unit: 15,
      tick: 16,
      dataLabel: 16,
      legend: 14,
      footnote: 12,
      caption: 18,
    },
  },
  categories: ["(가)", "(나)", "(다)"],
  series: [{ label: "|pH−pOH|", values: [4, 7, 7], fill: "solid-light" }],
  xAxis: { arrow: false },
  yAxis: {
    label: "|pH−pOH|",
    verticalStack: false,
    domain: [0, 9.8],
    ticks: [
      { value: 4, label: "*a*−2" },
      { value: 7, label: "*a*" },
    ],
  },
  annotations: [
    { kind: "dropline", x: "(가)", y: 4, toX: false, toY: true },
    { kind: "dropline", x: "(다)", y: 7, toX: false, toY: true },
  ],
};

/** 4. 시계열·계열 비교선 — 화학Ⅱ 2027-CSAT-Q19-F02 (423x432, 0.98:1) */
export const chemLineFixture: KiceChartSpec = {
  type: "kice-line",
  width: 340,
  height: 346,
  frame: "axes",
  theme: {
    fontSize: {
      title: 17,
      axisLabel: 16.5,
      unit: 15.5,
      tick: 16.5,
      dataLabel: 16.5,
      legend: 14.5,
      footnote: 12.5,
      caption: 19,
    },
  },
  series: [
    {
      label: "Ⅱ",
      lineStyle: "solid",
      curve: "smooth",
      directLabel: "end",
      points: [
        [0, 6],
        [1, 8],
        [2, 10.1],
        [3, 11],
        [3.6, 11.4],
      ],
    },
    {
      label: "Ⅰ",
      lineStyle: "solid",
      curve: "smooth",
      directLabel: "end",
      points: [
        [0, 2.5],
        [1, 4],
        [2, 4.7],
        [3, 5],
        [3.6, 5.1],
      ],
    },
  ],
  xAxis: {
    label: "반응 시간",
    labelVoice: "gothic",
    domain: [0, 3.9],
    ticks: [
      { value: 1, label: "*t*" },
      { value: 3, label: "2*t*" },
    ],
  },
  yAxis: {
    label: "[B]+[C]\n(M)",
    verticalStack: false,
    domain: [0, 14],
    ticks: [
      { value: 4, label: "4*a*" },
      { value: 5, label: "5*a*" },
      { value: 8, label: "8*a*" },
      { value: 11, label: "11*a*" },
    ],
  },
  annotations: [
    { kind: "dropline", x: 1, y: 8, toX: true, toY: true },
    { kind: "dropline", x: 1, y: 4, toX: false, toY: true },
    { kind: "dropline", x: 3, y: 11, toX: true, toY: true },
    { kind: "dropline", x: 3, y: 5, toX: false, toY: true },
  ],
  caption: "(나)",
};

/** 5. 고도·수심별 연직 분포선 — 지구과학Ⅰ 2023-JUN-Q05-F01 (303x369, 0.82:1) */
export const oceanDepthProfileFixture: KiceChartSpec = {
  type: "kice-line",
  width: 240,
  height: 292,
  frame: "box",
  series: [
    {
      label: "A",
      lineStyle: "solid",
      points: [
        [8, 0],
        [8, 75],
      ],
    },
    {
      label: "B",
      lineStyle: "dashed",
      curve: "smooth",
      points: [
        [27, 0],
        [27, 10],
        [15, 22],
        [9.5, 36],
        [8.4, 55],
        [8.2, 75],
      ],
    },
  ],
  xAxis: {
    label: "수온(℃)",
    position: "top",
    domain: [0, 30],
    ticks: [0, 10, 20, 30],
    hideZero: true,
    minorSubdivisions: 2,
  },
  yAxis: {
    label: "깊이 (m)",
    domain: [0, 200],
    reverse: true,
    step: 50,
  },
  legend: { position: "bottom-right", framed: true, inset: 0, voice: "serif" },
};

/** 6. 크기 기호 산점도 — 한국지리 2026-CSAT-Q09-F01 */
export const climateBubbleFixture: KiceChartSpec = {
  type: "kice-scatter",
  width: 440,
  height: 326,
  series: [
    {
      points: [
        { x: 1.0, y: 22.8, size: 2.2, label: "(가)", labelOffset: [16, 0] },
        { x: 6.2, y: 15.2, size: 1.2, label: "(나)", labelOffset: [4, -19] },
        { x: 0.4, y: 12.2, size: 5.8, label: "(다)", labelOffset: [15, 22] },
        { x: 18.0, y: 12.0, size: 3.6, label: "(라)", labelOffset: [-22, 0] },
      ],
    },
  ],
  xAxis: { label: "한파 일수", labelVoice: "gothic", unit: "(일)", domain: [0, 20], step: 5, grid: true },
  yAxis: { label: "폭염 일수", labelVoice: "gothic", unit: "(일)", domain: [0, 25], step: 5, grid: true },
  sizeLegend: {
    title: "호우 일수(일)",
    values: [1, 3, 6],
    position: "right",
  },
  footnotes: ["* 폭염 일수와 한파 일수는 원의 가운데 값임.", "** 1991~2020년의 평년값임."],
  footnoteVoice: "gothic",
  source: "(기상청)",
};

/** 7. 좌우 대칭 막대·인구 피라미드 — 세계지리 2026-SEP-Q10-F01 (775x305, 2.54:1) */
const ages = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85];
const makeRows = (left: number[], right: number[]) =>
  ages.map((a, i) => ({ label: String(a), yValue: a, left: left[i], right: right[i] }));

export const populationPyramidFixture: KiceChartSpec = {
  type: "kice-pyramid",
  width: 700,
  height: 278,
  leftFill: "#C6C6C6",
  maxValue: 12,
  xStep: 4,
  yTicks: [0, 20, 40, 60, 80],
  yMax: 90,
  panels: [
    {
      rows: makeRows(
        [2.7, 2.8, 2.6, 2.6, 5.2, 9.4, 10.6, 9.0, 6.6, 4.7, 3.2, 2.2, 1.1, 0.5, 0.3, 0.1, 0.05, 0.02],
        [2.6, 2.7, 2.5, 2.2, 3.4, 4.0, 4.4, 4.3, 3.1, 2.0, 1.5, 1.3, 0.7, 0.4, 0.25, 0.15, 0.08, 0.04],
      ),
    },
    {
      rows: makeRows(
        [5.2, 5.8, 5.4, 4.6, 4.2, 3.8, 3.6, 3.5, 3.2, 2.8, 2.3, 1.9, 1.5, 1.1, 0.7, 0.4, 0.2, 0.08],
        [5.0, 5.6, 5.2, 4.4, 4.0, 3.7, 3.6, 3.5, 3.3, 2.9, 2.4, 2.0, 1.6, 1.2, 0.8, 0.5, 0.25, 0.1],
      ),
    },
    {
      rows: makeRows(
        [3.3, 3.7, 3.7, 3.6, 3.9, 3.8, 3.8, 3.8, 3.9, 3.4, 2.9, 2.7, 2.1, 1.6, 1.2, 0.8, 0.5, 0.3],
        [3.1, 3.6, 3.6, 3.5, 3.7, 3.7, 3.6, 3.7, 3.7, 3.4, 3.0, 2.8, 2.3, 1.9, 1.5, 1.1, 0.7, 0.5],
      ),
    },
  ],
  footnotes: ["* 85세 이상은 85~90세로 처리함."],
  footnoteVoice: "serif",
};

/** 8. 구성비 이중 원그래프 — 지구과학Ⅱ 2027-CSAT-Q10-F02 (471x399, 1.18:1) */
export const geologyDualPieFixture: KiceChartSpec = {
  type: "kice-pie",
  width: 390,
  height: 332,
  theme: {
    fontSize: {
      title: 17,
      axisLabel: 16,
      unit: 15,
      tick: 15,
      dataLabel: 16,
      legend: 14.5,
      footnote: 12.5,
      caption: 19,
    },
  },
  slices: [
    { label: "ㄴ", value: 22.6, displayValue: "㉡\n22.6", fill: "solid-light" },
    { label: "ㄷ", value: 42.6, displayValue: "㉢\n42.6", fill: "solid-mid" },
    { label: "ㄱ", value: 34.8, displayValue: "㉠\n34.8", fill: "solid-dark" },
  ],
  outerSlices: [
    // ㉡ (22.6%): 신생대 + 중생대 + 고생대 = 22.6%
    { label: "신생대", value: 2.2, outside: true },
    { label: "중생대", value: 12.6 },
    { label: "고생대", value: 7.8, outside: true },
    // ㉢ (42.6%): 원생 누대 + 시생 누대 = 42.6%
    { label: "원생 누대", value: 2.2, outside: true },
    { label: "시생 누대", value: 40.4 },
    // ㉠ (34.8%): 신생대 + 중생대 = 34.8%
    { label: "신생대", value: 4.2, outside: true },
    { label: "중생대", value: 30.6 },
  ],
  unitBox: "단위: %",
  caption: "(나)",
};

/** 9. 이종 그래프 병렬 패널 — 세계지리 2023-JUN-Q19-F01 (760x462, 1.65:1) */
export const urbanizationPanelFixture: KiceChartSpec = {
  type: "kice-panel",
  gap: 20,
  panels: [
    {
      type: "kice-scatter",
      width: 325,
      height: 350,
      title: "〈1960년과 2015년의 도시화율〉",
      titleVoice: "gothic",
      series: [
        {
          marker: "circle",
          markerRadius: 3.4,
          points: [
            { x: 19, y: 41, label: "아프리카", labelOffset: [2, 26], leader: true, voice: "gothic" },
            { x: 21, y: 48, label: "(가)", labelOffset: [24, -4], leader: true, voice: "serif" },
            { x: 49, y: 80, label: "라틴\n아메리카", labelOffset: [-6, -24], leader: true, voice: "gothic" },
            { x: 57, y: 74, label: "(나)", labelOffset: [-12, 24], leader: true, voice: "serif" },
            { x: 67, y: 68, label: "(다)", labelOffset: [10, 26], leader: true, voice: "serif" },
            { x: 70, y: 82, label: "앵글로\n아메리카", labelOffset: [3, -22], leader: true, voice: "gothic" },
          ],
        },
      ],
      xAxis: { label: "1960년", unit: "(%)", domain: [0, 100], step: 20, grid: true },
      yAxis: { label: "2015년", unit: "(%)", domain: [0, 100], step: 20, grid: true },
    },
    {
      type: "kice-bar",
      width: 325,
      height: 350,
      title: "〈도시 및 촌락 인구 증가율〉",
      titleVoice: "gothic",
      categories: [
        "아\n프\n리\n카",
        "(가)",
        "(나)",
        "(다)",
        "라\n틴\t아\n메\n리\n카",
        "앵\n글\n로\t아\n메\n리\n카",
      ],
      series: [
        { label: "도시 인구 증가율", values: [3.68, 2.42, 0.34, 1.54, 1.47, 0.95], fill: "solid-dark" },
        { label: "촌락 인구 증가율", values: [1.85, -0.15, -0.6, 1.5, -0.16, -0.14], fill: "solid-mid" },
      ],
      xAxis: { labelVoice: "gothic" },
      yAxis: { unit: "(%)", domain: [-1, 4], step: 1, grid: true },
      categorySeparators: true,
      legend: { position: "top-right", framed: true, inset: 0, swatchStyle: "square", voice: "gothic" },
      footnotes: ["* 2010~2015년 기준임."],
      footnoteVoice: "gothic",
    },
  ],
};
