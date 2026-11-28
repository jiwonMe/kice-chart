import type { KiceChartSpec } from "../src/index";

/** 25. 계단형 상태 변화 — 물리학Ⅰ 2027-CSAT-Q14-F02 */
export const stepMomentumFixture: KiceChartSpec = {
  type: "kice-line",
  width: 285,
  height: 185,
  frame: "axes",
  series: [
    {
      label: "B",
      curve: "step-open",
      strokeWidth: 2.2,
      points: [
        [0, 0],
        [1, 3],
        [6, 2],
        [10.5, 2],
      ],
    },
  ],
  xAxis: {
    label: "*t*",
    domain: [0, 11.5],
    showOrigin: true,
    ticks: [
      { value: 1, label: "*t*_0" },
      { value: 6, label: "6*t*_0" },
      { value: 9, label: "9*t*_0" },
    ],
  },
  yAxis: {
    label: "B의 운동량",
    verticalStack: false,
    labelVoice: "gothic",
    domain: [0, 4.1],
    ticks: [
      { value: 2, label: "2*p*" },
      { value: 3, label: "3*p*" },
    ],
  },
  annotations: [
    { kind: "dropline", x: 1, y: 3, toX: false, toY: true },
    { kind: "dropline", x: 6, y: 2, toX: true, toY: true },
    { kind: "dropline", x: 9, y: 2, toX: true, toY: false },
  ],
  caption: "(나)",
};

/** 26. 구간별 직선·운동 그래프 — 물리학Ⅱ 2027-CSAT-Q06-F02 */
export const piecewiseMotionFixture: KiceChartSpec = {
  type: "kice-line",
  width: 280,
  height: 175,
  frame: "axes",
  series: [
    {
      label: "x",
      curve: "linear",
      strokeWidth: 2.0,
      points: [
        [0, 0],
        [2, 1],
        [4, 1],
        [6, 0],
      ],
    },
  ],
  xAxis: {
    label: "*t*",
    domain: [0, 6.7],
    showOrigin: true,
    ticks: [
      { value: 1, label: "*t*_1" },
      { value: 3, label: "*t*_2" },
      { value: 5, label: "*t*_3" },
    ],
  },
  yAxis: {
    label: "*x*",
    verticalStack: false,
    domain: [0, 1.38],
    ticks: [{ value: 1, label: "*d*" }],
  },
  annotations: [
    { kind: "dropline", x: 1, y: 0.5, toX: true, toY: false },
    { kind: "dropline", x: 2, y: 1, toX: false, toY: true },
    { kind: "dropline", x: 3, y: 1, toX: true, toY: false },
    { kind: "dropline", x: 5, y: 0.5, toX: true, toY: false },
  ],
  caption: "(나)",
};

/** 27. 두 변수의 함수·관계 곡선 — 물리학Ⅱ 2023-JUN-Q16-F02 (y=0 교차 X축) */
export const magneticFieldLineFixture: KiceChartSpec = {
  type: "kice-line",
  width: 245,
  height: 225,
  frame: "axes",
  series: [
    {
      label: "B",
      curve: "linear",
      strokeWidth: 2.0,
      points: [
        [0, -1],
        [1, 0],
        [2.05, 1.05],
      ],
    },
  ],
  xAxis: {
    label: "*I*",
    domain: [0, 2.3],
    crossZero: true,
    showOrigin: true,
    tickDir: "cross",
    ticks: [{ value: 1, label: "*I*_C" }],
  },
  yAxis: {
    label: "자기장",
    verticalStack: false,
    labelVoice: "gothic",
    domain: [-1.4, 1.55],
    ticks: [{ value: -1, label: "−*B*_0" }],
  },
  caption: "(나)",
};

/** 28. 두 변수 좌표의 변화 경로 — 지구과학Ⅰ 2023-JUN-Q15-F01 (H-R도 진화 경로) */
export const hrEvolutionPathFixture: KiceChartSpec = {
  type: "kice-line",
  width: 265,
  height: 260,
  frame: "box",
  series: [
    // Main sequence dashed diagonal
    {
      label: "주계열",
      lineStyle: "dashed",
      strokeWidth: 1.0,
      curve: "smooth",
      points: [
        [8, 95],
        [36, 70],
        [67, 46],
        [88, 28],
        [95, 12],
      ],
    },
    // Stellar evolution path with end arrowhead & milestones A_0, A_1, A_2
    {
      label: "진화",
      lineStyle: "solid",
      strokeWidth: 2.0,
      curve: "smooth",
      arrowEnd: true,
      points: [
        [67, 46],
        [67, 52],
        [77, 53],
        [85, 73],
        [72, 60],
        [81, 80],
        [45, 81],
        [12, 64],
        [14, 38],
        [52, 18],
        [72, 8],
      ],
      milestones: [
        { x: 67, y: 46, label: "A_0", labelOffset: [-4, 16] },
        { x: 85, y: 73, label: "A_1", labelOffset: [9, 0] },
        { x: 52, y: 18, label: "A_2", labelOffset: [-2, 16] },
      ],
    },
  ],
  xAxis: { label: "표면 온도", labelVoice: "gothic", domain: [0, 100], hideLabels: true, tickDir: "none" },
  yAxis: { label: "광도", labelVoice: "gothic", domain: [0, 100], hideLabels: true, tickDir: "none" },
  legend: { position: "none" },
  annotations: [{ kind: "callout", x: 43, y: 58, dx: 0, dy: 0, text: "주계열", rotate: 38, voice: "gothic" }],
};

/** 29. 막대·표 복합 — 한국지리 2023-SEP-Q06-F01 (막대 차트 + 경도 표 병렬) */
export const northKoreaBarTableFixture: KiceChartSpec = {
  type: "kice-panel",
  title: "〈북한 (가)~(다) 도시의 인구와 위치 정보〉",
  titleVoice: "gothic",
  gap: 16,
  panels: [
    {
      type: "kice-bar",
      width: 320,
      height: 235,
      categories: ["(가)", "(나)", "(다)"],
      barWidthRatio: 0.48,
      series: [{ label: "인구", values: [311, 66, 33], fill: "solid-dark" }],
      yAxis: { unit: "(만 명)", domain: [0, 350], step: 50, grid: true },
      categorySeparators: true,
      leftNote: "(2021)",
      source: "(통계청)",
    },
    {
      type: "kice-table",
      width: 195,
      height: 235,
      rowHeight: 31,
      colWidths: [1, 1.9],
      headers: ["도시", "경도"],
      rows: [
        ["(가)", "125° 45′ E"],
        ["(나)", "129° 46′ E"],
        ["(다)", "124° 23′ E"],
      ],
    },
  ],
};

/** 30. 범주별 점 비교 — 사회·문화 2026-JUN-Q07-F01 (축 생략 물결 + 세로 구분선 + 우측 범례) */
export const categoryDotCompareFixture: KiceChartSpec = {
  type: "kice-combo",
  width: 440,
  height: 215,
  categories: ["A", "B"],
  bars: [],
  lines: [
    { label: "연평균 임금", pointsOnly: true, marker: "circle", markerRadius: 3.6, values: [7.0, 4.1] },
    { label: "하위 25%의 연평균 임금", pointsOnly: true, marker: "square", markerRadius: 3.3, values: [4.5, 3.5] },
    { label: "상위 25%의 연평균 임금", pointsOnly: true, marker: "triangle", markerRadius: 3.6, values: [9.0, 4.65] },
  ],
  yAxis: {
    unit: "(천만 원)",
    domain: [2, 10],
    ticks: [
      { value: 2, label: "0" },
      { value: 4, label: "4" },
      { value: 6, label: "6" },
      { value: 8, label: "8" },
      { value: 10, label: "10" },
    ],
    minorSubdivisions: 2,
    grid: true,
    minorGrid: true,
    axisBreak: true,
  },
  categoryDividers: true,
  legend: { position: "right", framed: true, voice: "gothic" },
};

/** 31. 분광 세기·파장 곡선 — 생명과학Ⅱ 2023-JUN-Q17-F02 (엽록소 광흡수 곡선) */
export const absorptionSpectrumFixture: KiceChartSpec = {
  type: "kice-line",
  width: 340,
  height: 210,
  frame: "axes",
  series: [
    {
      label: "Y",
      lineStyle: "solid",
      strokeWidth: 1.9,
      curve: "smooth",
      points: [
        [400, 3],
        [420, 12],
        [435, 30],
        [450, 45],
        [462, 95],
        [478, 35],
        [495, 6],
        [540, 6],
        [595, 9],
        [635, 6],
        [652, 32],
        [670, 8],
        [695, 1],
      ],
    },
    {
      label: "X",
      lineStyle: "dashed",
      strokeWidth: 1.7,
      curve: "smooth",
      points: [
        [400, 26],
        [414, 48],
        [424, 45],
        [436, 65],
        [450, 25],
        [470, 8],
        [500, 4],
        [560, 6],
        [620, 9],
        [655, 8],
        [672, 54],
        [690, 12],
        [720, 1],
      ],
    },
  ],
  xAxis: { label: "파장(nm)", labelVoice: "gothic", domain: [400, 725], ticks: [400, 450, 500, 550, 600, 650, 700] },
  yAxis: { label: "빛의 흡수율", labelVoice: "gothic", domain: [0, 105], hideLabels: true, tickDir: "none" },
  legend: { position: "none" },
  annotations: [
    { kind: "callout", x: 434, y: 63, dx: -14, dy: -22, text: "X", leader: true },
    { kind: "callout", x: 652, y: 31, dx: -16, dy: -22, text: "Y", leader: true },
  ],
};

/** 32. 상태 경로·순환선 — 물리학Ⅰ 2027-CSAT-Q06-F01 (P–V 열기관 순환선 + 곡선 등온선 + 축 생략) */
export const pvCycleFixture: KiceChartSpec = {
  type: "kice-scatter",
  width: 245,
  height: 215,
  frame: "axes",
  series: [
    {
      connect: true,
      connectArrows: true,
      closed: true,
      marker: "circle",
      markerRadius: 3.4,
      points: [
        { x: 28, y: 48, label: "A", labelOffset: [-14, 0] },
        { x: 28, y: 88, label: "B", labelOffset: [-14, 0], curveBulge: 14 },
        { x: 82, y: 42, label: "C", labelOffset: [14, 0] },
        { x: 82, y: 20, label: "D", labelOffset: [14, 0], curveBulge: -12 },
      ],
    },
  ],
  xAxis: { label: "부피", labelVoice: "gothic", domain: [0, 100], hideLabels: true, tickDir: "none", axisBreak: true, showOrigin: true },
  yAxis: { label: "압력", verticalStack: false, labelVoice: "gothic", domain: [0, 100], hideLabels: true, tickDir: "none", axisBreak: true },
  annotations: [
    { kind: "dropline", x: 28, y: 48, toX: true, toY: false },
    { kind: "dropline", x: 82, y: 20, toX: true, toY: false },
  ],
};

/** 33. 좌표 평면의 범위·영역 — 지구과학Ⅰ 2023-JUN-Q13-F01 (마그마 생성 온도-깊이 곡선 + 과정 화살표) */
export const magmaMeltingFixture: KiceChartSpec = {
  type: "kice-line",
  width: 315,
  height: 215,
  frame: "box",
  series: [
    // 지하 온도 분포 (bold solid)
    {
      label: "지하 온도 분포",
      lineStyle: "solid",
      strokeWidth: 2.0,
      curve: "smooth",
      points: [
        [0, 0],
        [450, 26],
        [860, 62],
        [1180, 98],
        [1320, 120],
        [1400, 145],
      ],
    },
    // ㉠ 물이 포함된 화강암 용융 곡선 (dashed black)
    {
      label: "ㄱ",
      lineStyle: "dashed",
      strokeWidth: 1.15,
      curve: "smooth",
      points: [
        [940, 0],
        [720, 12],
        [635, 32],
        [618, 52],
        [618, 70],
      ],
    },
    // ㉡ 물이 포함된 맨틀 용융 곡선 (dashed gray)
    {
      label: "ㄴ",
      lineStyle: "dashed",
      strokeColor: "#707070",
      strokeWidth: 1.15,
      curve: "smooth",
      points: [
        [1170, 0],
        [1050, 28],
        [985, 62],
        [1060, 102],
        [1190, 145],
      ],
    },
    // ㉢ 물이 포함되지 않은 맨틀 용융 곡선 (solid gray)
    {
      label: "ㄷ",
      lineStyle: "solid",
      strokeColor: "#707070",
      strokeWidth: 1.15,
      curve: "linear",
      points: [
        [1170, 0],
        [1620, 145],
      ],
    },
  ],
  xAxis: { label: "온도(℃)", labelVoice: "gothic", position: "top", domain: [0, 1860], ticks: [0, 500, 1000, 1500], hideZero: true },
  yAxis: { label: "깊이 (km)", labelVoice: "gothic", domain: [0, 145], reverse: true, ticks: [0, 50, 100] },
  legend: { position: "none" },
  annotations: [
    { kind: "arrow", x1: 440, y1: 26, x2: 780, y2: 26, startDot: true, endDot: true, startLabel: "a", startLabelOffset: [-12, 0], endLabel: "a′", endLabelOffset: [12, 0], color: "#444444", strokeWidth: 1.7 },
    { kind: "arrow", x1: 1310, y1: 120, x2: 1270, y2: 20, startDot: true, endDot: true, startLabel: "b", startLabelOffset: [12, 0], endLabel: "b′", endLabelOffset: [12, 0], color: "#444444", strokeWidth: 1.7 },
    { kind: "arrow", x1: 1570, y1: 126, x2: 1130, y2: 126, startDot: true, endDot: true, startLabel: "c", startLabelOffset: [12, 0], endLabel: "c′", endLabelOffset: [-13, 0], color: "#444444", strokeWidth: 1.7 },
    { kind: "callout", x: 618, y: 56, dx: -22, dy: 0, text: "㉠", leader: true },
    { kind: "callout", x: 990, y: 56, dx: 20, dy: 0, text: "㉡", leader: true },
    { kind: "callout", x: 1350, y: 56, dx: 20, dy: 0, text: "㉢", leader: true },
    { kind: "callout", x: 860, y: 66, dx: -26, dy: 28, text: "지하\n온도 분포", leader: true, voice: "gothic" },
  ],
};

/** 34. 파형·주기 곡선 — 물리학Ⅰ 2023-JUN-Q10-F01 (y=0 교차 사인파 + 진행 방향 화살표) */
const wavePts: [number, number][] = Array.from({ length: 78 }, (_, i) => {
  const x = i * 0.1;
  return [x, Math.sin(Math.PI * x)];
});

export const waveCurveFixture: KiceChartSpec = {
  type: "kice-line",
  width: 470,
  height: 165,
  frame: "axes",
  series: [
    {
      label: "파동",
      curve: "linear",
      strokeWidth: 1.85,
      points: wavePts,
    },
  ],
  xAxis: {
    label: "*x*(m)",
    domain: [0, 8.2],
    crossZero: true,
    showOrigin: true,
    tickDir: "cross",
    ticks: [1, 2, 3, 4, 5, 6, 7],
    minorSubdivisions: 2,
  },
  yAxis: {
    label: "변위",
    verticalStack: false,
    labelVoice: "gothic",
    domain: [-1.45, 1.95],
    hideLabels: true,
    tickDir: "none",
  },
  annotations: [
    { kind: "arrow", x1: 0.95, y1: 1.42, x2: 1.95, y2: 1.42, label: "진행 방향", labelOffset: [0, -14], strokeWidth: 1.2 },
  ],
};
