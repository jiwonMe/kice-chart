import type { KiceChartSpec } from "../src/index";

/** 10. 상평형·상 경계 — 화학Ⅱ 2027-CSAT-Q10-F01 */
export const phaseDiagramFixture: KiceChartSpec = {
  type: "kice-phase",
  width: 280,
  height: 196,
  xAxis: { label: "온도(℃)", labelVoice: "gothic", domain: [0, 100], hideLabels: true, tickDir: "none" },
  yAxis: {
    label: "압력(atm)",
    verticalStack: false,
    labelVoice: "gothic",
    domain: [0, 11.5],
    ticks: [
      { value: 3.1, label: "0.006" },
      { value: 9.6, label: "10" },
    ],
  },
  curves: [
    // Sublimation curve (0 -> triple point)
    { points: [[0, 0], [18, 1.0], [32, 2.0], [42, 3.1]] },
    // Melting curve (negative slope for H2O)
    { points: [[42, 3.1], [34, 6.2], [25, 11.2]] },
    // Vaporization curve (triple point -> critical)
    { points: [[42, 3.1], [58, 4.6], [73, 7.0], [88, 11.2]] },
  ],
  regions: [
    { text: "고체", x: 16, y: 5.5, voice: "gothic" },
    { text: "액체", x: 52, y: 7.4, voice: "gothic" },
    { text: "기체", x: 70, y: 2.5, voice: "gothic" },
  ],
  annotations: [{ kind: "dropline", x: 42, y: 3.1, toX: false, toY: true }],
};

/** 11. 에너지 준위·전이 — 물리학Ⅰ 2027-CSAT-Q04-F01 */
export const energyLevelFixture: KiceChartSpec = {
  type: "kice-energy-level",
  width: 285,
  height: 315,
  axisLabel: "에너지",
  levels: [
    { id: "1", energy: -1.0, leftLabel: "−*E*_0", rightLabel: "*n*=1" },
    { id: "2", energy: -0.25, leftLabel: { sign: "−", num: "1", den: "4", suffix: "*E*_0" }, rightLabel: "*n*=2" },
    { id: "3", energy: -1 / 9, leftLabel: { sign: "−", num: "1", den: "9", suffix: "*E*_0" }, rightLabel: "*n*=3" },
    { id: "4", energy: -1 / 16, leftLabel: { sign: "−", num: "1", den: "16", suffix: "*E*_0" }, rightLabel: "*n*=4" },
  ],
  transitions: [
    { from: "4", to: "1", label: "a", xPos: 0.14 },
    { from: "3", to: "2", label: "b", xPos: 0.54 },
    { from: "4", to: "3", label: "c", xPos: 0.86 },
  ],
};

/** 12. 방사축·극좌표 그래프 — 한국지리 2027-CSAT-Q18-F02 */
export const polarRiverFixture: KiceChartSpec = {
  type: "kice-polar",
  width: 560,
  axes: ["범람원\n면적", "하상의\n해발 고도", "하구와의\n거리"],
  centerLabel: "(저)",
  outerEndLabel: "(고)",
  columns: 3,
  panels: [
    {
      badge: "①",
      series: [
        { label: "(가) 하천", values: [0.85, 0.85, 0.85], lineStyle: "solid", shape: "circle" },
        { label: "(나) 하천", values: [0.52, 0.52, 0.52], lineStyle: "dashed", shape: "circle" },
      ],
    },
    {
      badge: "②",
      series: [
        { label: "(가) 하천", values: [0.55, 0.55, 0.55], lineStyle: "solid", shape: "circle" },
        { label: "(나) 하천", values: [0.85, 0.85, 0.85], lineStyle: "dashed", shape: "circle" },
      ],
    },
    {
      badge: "③",
      series: [
        { label: "(가) 하천", values: [0.72, 0.72, 0.72], lineStyle: "solid", shape: "circle" },
        { label: "(나) 하천", values: [0.88, 0.52, 0.52], lineStyle: "dashed", shape: "polygon" },
      ],
    },
  ],
  legend: { position: "bottom", layout: "row", framed: true },
  footnotes: ["* (고)는 넓음, 높음, 멀음을, (저)는 좁음, 낮음, 가까움을 의미함."],
};

/** 13. 변수 평면의 등치선 — 지구과학Ⅰ 2027-CSAT-Q13-F01 */
const xs = Array.from({ length: 25 }, (_, i) => 0.5 + i * 0.5);
const ys = Array.from({ length: 29 }, (_, j) => -70 + j * 5);
const zGrid = ys.map((lat) =>
  xs.map((m) => {
    const shift = 14 * Math.sin(((m - 4) / 12) * Math.PI * 2);
    const north = 6.5 * Math.exp(-Math.pow((lat - (38 + shift * 0.3)) / 24, 2)) * (0.7 + 0.35 * Math.cos(((m - 1) / 12) * Math.PI * 2));
    const south = -7.2 * Math.exp(-Math.pow((lat + (32 - shift * 0.35)) / 26, 2)) * (0.75 + 0.3 * Math.cos(((m - 7) / 12) * Math.PI * 2));
    return north + south;
  }),
);

export const contourTransportFixture: KiceChartSpec = {
  type: "kice-contour",
  width: 470,
  height: 265,
  grid: {
    xValues: xs,
    yValues: ys,
    z: zGrid,
    levels: [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6],
  },
  xAxis: { label: "시간(월)", labelVoice: "gothic", domain: [0.5, 12.5], ticks: [1, 3, 5, 7, 9, 11] },
  yAxis: {
    label: "위도",
    labelVoice: "gothic",
    domain: [-70, 70],
    ticks: [
      { value: -60, label: "60°" },
      { value: -30, label: "30°" },
      { value: 0, label: "0°" },
      { value: 30, label: "30°" },
      { value: 60, label: "60°" },
    ],
  },
  annotations: [
    { kind: "yband", from: 26, to: 33, fill: "solid-mid", opacity: 0.6 },
    { kind: "yband", from: -4, to: 3, fill: "solid-mid", opacity: 0.6 },
  ],
  rightLabels: [
    { y: 29.5, text: "A" },
    { y: -0.5, text: "B" },
  ],
  unitBox: "단위: 10^{15} W",
};

/** 14. 수온·염분도 — 지구과학Ⅰ 2023-SEP-Q03-F01 */
export const tsDiagramFixture: KiceChartSpec = {
  type: "kice-ts-diagram",
  width: 315,
  height: 270,
  xAxis: { label: "염분(psu)", labelVoice: "gothic", domain: [27, 35], ticks: [27, 29, 31, 33, 35] },
  yAxis: { label: "수온\n(℃)", labelVoice: "gothic", domain: [6, 24], ticks: [6, 10, 14, 18, 22] },
  isopycnalLabel: { text: "등밀도선", x: 28.1, y: 12.6, dx: 12, dy: 8 },
  series: [
    {
      label: "A",
      marker: "circle-open",
      markerRadius: 2.5,
      connect: true,
      points: [
        { x: 31.2, y: 22.1, label: "0 m", labelOffset: [-26, -2], leader: true },
        { x: 30.8, y: 20.8 },
        { x: 31.4, y: 19.3, label: "A", labelOffset: [-18, 2] },
        { x: 31.6, y: 17.5 },
        { x: 31.9, y: 15.0 },
        { x: 32.1, y: 12.2 },
        { x: 32.5, y: 9.8 },
        { x: 32.4, y: 7.9, label: "50 m", labelOffset: [-28, 3], leader: true },
      ],
    },
    {
      label: "B",
      marker: "circle",
      markerRadius: 2.3,
      connect: true,
      points: [
        { x: 33.9, y: 14.2, label: "0 m", labelOffset: [-8, -22], leader: true },
        { x: 34.1, y: 14.1, label: "B", labelOffset: [-14, 0] },
        { x: 34.3, y: 14.1 },
        { x: 34.5, y: 14.0, label: "50 m", labelOffset: [0, 22], leader: true },
      ],
    },
  ],
};

/** 15. 풍향·풍속 관측 시계열 — 지구과학Ⅰ 2023-JUN-Q08-F02 */
export const windBarbFixture: KiceChartSpec = {
  type: "kice-wind-barb",
  width: 360,
  speedUnit: "m/s",
  observations: [
    { time: "05 시", directionDeg: 112, speed: 10 },
    { time: "08 시", directionDeg: 138, speed: 10 },
    { time: "11 시", directionDeg: 230, speed: 20 },
  ],
};

/** 16. 스펙트럼선 위치 — 물리학Ⅰ 2023-JUN-Q07-F02 */
export const spectrumFixture: KiceChartSpec = {
  type: "kice-spectrum",
  width: 315,
  domain: [400, 700],
  ticks: [400, 500, 600, 700],
  axisLabel: "파장(nm)",
  strips: [
    {
      kind: "emission",
      lines: [
        { value: 432, badge: "㉠" },
        { value: 482 },
      ],
    },
    {
      kind: "absorption",
      lines: [{ value: 482 }, { value: 650 }],
    },
  ],
  connectors: [{ value: 482, fromStrip: 0, toStrip: 1 }],
  caption: "(나)",
};

/** 17. 단일 수치축·구간 표지 — 물리학Ⅰ 2023-JUN-Q03-F01 */
export const numberLineFixture: KiceChartSpec = {
  type: "kice-number-line",
  width: 450,
  domain: [1e-13, 3e3],
  scale: "log",
  axisLabel: "파장(m)",
  ticks: [
    { value: 1e-12, label: "10^{-12}" },
    { value: 1e-9, label: "10^{-9}" },
    { value: 1e-6, label: "10^{-6}" },
    { value: 1e-3, label: "10^{-3}" },
    { value: 1, label: "1" },
    { value: 1e3, label: "10^3" },
  ],
  minorTicks: [1e-13, 1e-11, 1e-10, 1e-8, 1e-7, 1e-5, 1e-4, 1e-2, 1e-1, 1e1, 1e2],
  bands: [
    { label: "감마선", from: 1e-13, to: 1e-11, row: 0 },
    { label: "X선", from: 3e-12, to: 2e-9, row: 1 },
    { label: "자외선", from: 1e-9, to: 3e-7, row: 0 },
    { label: "가시광선", from: 6e-9, to: 1e-5, row: 1, zoomRange: [3e-7, 8e-7] },
    { label: "적외선", from: 8e-7, to: 3e-4, row: 0 },
    { label: "A", from: 2e-4, to: 1, row: 1 },
    { label: "라디오파", from: 3e-1, to: 3e3, row: 0 },
  ],
  caption: "(가)",
};

/** 18. 반응 경로·에너지 장벽 — 화학Ⅱ 2023-CSAT-Q03-F01 */
export const reactionPathFixture: KiceChartSpec = {
  type: "kice-reaction-path",
  width: 270,
  height: 215,
  yLabel: "엔탈피",
  xLabel: "반응의 진행",
  reactantLabel: "A(*g*)",
  productLabel: "B(*g*)",
  curves: [{ reactantEnergy: 20, peakEnergy: 88, productEnergy: 46 }],
};

/** 19. 입체 좌표·세 지표 비교 — 한국지리 2023-JUN-Q02-F01 */
export const ternaryCubeFixture: KiceChartSpec = {
  type: "kice-ternary",
  mode: "cube",
  width: 440,
  height: 320,
  axes: ["자본 투입 규모", "건물 평균 층수", "기존 건물 활용도"],
  originLabel: "(저)",
  highLabel: "(고)",
  points: [
    { label: "A", coords: [0, 1, 1], labelOffset: [0, -14] },
    { label: "B", coords: [1, 1, 1], labelOffset: [0, -14] },
    { label: "C", coords: [1, 1, 0], labelOffset: [0, -14] },
    { label: "D", coords: [0, 0, 1], labelOffset: [0, 16] },
    { label: "E", coords: [1, 0, 1], labelOffset: [0, 16] },
  ],
  footnotes: ["* (고)는 큼, 높음, 많음을, (저)는 작음, 낮음, 적음을 의미함."],
  footnoteVoice: "gothic",
};

/** 20. 누적 면적 / 질량비 변화 — 지구과학Ⅰ 2026-JUN-Q13-F01 */
export const areaMassFixture: KiceChartSpec = {
  type: "kice-area",
  width: 340,
  height: 200,
  stacked: false,
  series: [
    {
      label: "수소+헬륨",
      points: [
        [0, 86],
        [3, 98],
        [9.3, 98.5],
        [9.5, 0],
      ],
      markers: [
        { x: 0.8, y: 89.2, label: "A", labelOffset: [0, 18] },
        { x: 8.6, y: 98.4, label: "B", labelOffset: [0, 18] },
        { x: 9.4, y: 50, label: "C", labelOffset: [-14, 0] },
      ],
    },
  ],
  xAxis: { label: "시간", labelVoice: "gothic", domain: [0, 10], hideLabels: true, tickDir: "none", arrow: true },
  yAxis: { label: "질량비\n(%)", labelVoice: "gothic", domain: [0, 110], ticks: [0, 50, 100] },
  annotations: [{ kind: "hline", value: 100, lineStyle: "dashed" }],
};

/** 21. 에너지띠·띠 간격 — 물리학Ⅰ 2023-JUN-Q05-F01 */
export const energyBandFixture: KiceChartSpec = {
  type: "kice-energy-band",
  width: 390,
  height: 215,
  axisLabel: "에너지",
  domain: [0, 10],
  levels: [
    { value: 3.4, label: "*E*_1" },
    { value: 5.5, label: "*E*_2" },
    { value: 8.0, label: "*E*_3" },
  ],
  conductionLabel: "전도띠",
  valenceLabel: "원자가 띠",
  electronLabel: "전자",
  holeLabel: "양공",
  columns: [
    {
      label: "A",
      valence: [0.6, 3.4],
      conduction: [5.5, 7.6],
      electrons: 6,
      holes: 6,
      transition: { direction: "down", photonLabel: "빛" },
    },
    {
      label: "B",
      valence: [0.6, 3.4],
      conduction: [8.0, 10.1],
      electrons: 4,
      holes: 4,
      transition: { direction: "down", photonLabel: "빛" },
    },
  ],
};

/** 22. 단면 위 고도별 분포대 — 생명과학Ⅰ 2026-JUN-Q20-F01 */
export const elevationZoneFixture: KiceChartSpec = {
  type: "kice-elevation-zone",
  width: 265,
  height: 215,
  yLabel: "고도(상댓값)",
  leftEndLabel: "북",
  rightEndLabel: "남",
  zones: [
    { label: "활엽수림", leftTop: 26, rightTop: 34 },
    { label: "혼합림", leftTop: 55, rightTop: 68 },
    { label: "침엽수림", leftTop: 84, rightTop: 90, outside: true },
    { label: "관목림", leftTop: 100, rightTop: 100, outside: true },
  ],
};

/** 23. 비례 면적 분할도 — 세계지리 2024-CSAT-Q18-F01 */
export const treemapResourcesFixture: KiceChartSpec = {
  type: "kice-treemap",
  width: 630,
  panels: [
    {
      title: "(가)",
      items: [
        { label: "중국", value: 51 },
        { label: "인도", value: 11 },
        { label: "인도네시아", value: 8 },
        { label: "미국", value: 7 },
        { label: "오스트레\n일리아", value: 6 },
        { label: "기타", value: 17, fill: "solid-white" },
      ],
    },
    {
      title: "(나)",
      items: [
        { label: "미국", value: 18 },
        { label: "사우디아라비아", value: 13 },
        { label: "러시아", value: 12 },
        { label: "캐나다", value: 6 },
        { label: "이라크", value: 5 },
        { label: "기타", value: 46, fill: "solid-white" },
      ],
    },
    {
      title: "(다)",
      items: [
        { label: "미국", value: 24 },
        { label: "러시아", value: 15 },
        { label: "이란", value: 6 },
        { label: "중국", value: 5 },
        { label: "캐나다", value: 5 },
        { label: "기타", value: 45, fill: "solid-white" },
      ],
    },
  ],
  source: "(2022)",
};

/** 24. 연령축 줄무늬 구간 — 지구과학Ⅰ 2026-JUN-Q09-F01 */
export const polarityStripFixture: KiceChartSpec = {
  type: "kice-polarity-strip",
  width: 365,
  height: 245,
  xAxis: { label: "거리(km)", labelVoice: "gothic", domain: [0, 160], ticks: [0, 50, 100, 150] },
  yAxis: { label: "연령\n(백만 년)", labelVoice: "gothic", domain: [0, 3.4], ticks: [1, 2, 3] },
  series: [
    {
      label: "A",
      directLabel: "end",
      points: [
        [0, 0],
        [10, 0.72],
        [26, 2.48],
        [33, 3.4],
      ],
    },
    {
      label: "B",
      directLabel: "end",
      points: [
        [0, 0],
        [44, 0.92],
        [78, 1.92],
        [111, 2.5],
        [128, 2.98],
        [142, 3.08],
        [156, 3.4],
      ],
    },
  ],
  highlights: [
    { x: 15, width: 5, badge: "㉠" },
    { x: 137, width: 5, badge: "㉡" },
  ],
  ageSpan: { fromAge: 0.96, toAge: 1.92, x: 107, label: "ⓐ" },
  stripLabel: "고지자기 줄무늬 분포",
  polarity: [
    { from: 0, to: 0.78, normal: true },
    { from: 0.78, to: 0.92, normal: false },
    { from: 0.92, to: 0.99, normal: true },
    { from: 0.99, to: 1.92, normal: false },
    { from: 1.92, to: 2.02, normal: true },
    { from: 2.02, to: 2.52, normal: false },
    { from: 2.52, to: 3.0, normal: true },
    { from: 3.0, to: 3.1, normal: false },
    { from: 3.1, to: 3.4, normal: true },
  ],
};
