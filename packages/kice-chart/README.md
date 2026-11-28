# kice-chart

대한민국 대학수학능력시험(수능) 및 한국교육과정평가원 모의고사(사탐·과탐 통계·과학 도표)를 **인쇄·시험지 조판 품질의 순수 벡터 SVG**로 생성하는 **zero-dependency TypeScript** 차트 라이브러리입니다.

[`Junhan2/ztd-charts`](https://github.com/Junhan2/ztd-charts)를 fork한 모노레포 위에 구축되었으며, 범용 기능(흑백 인쇄 테마, SVG 해칭 패턴, 이중 Y축, 반전 축, 버블 크기 범례 등)은 `upstream/main` 기준 PR 브랜치로 분리해 기여할 수 있는 구조를 유지합니다.

## 핵심 특징

- **런타임 의존성 0**: `renderKiceSvg(spec)`는 DOM, React, D3 없이 순수 TypeScript로 결정론적 `<svg>` 문자열을 생성합니다.
- **시험지 흑백 인쇄 최적화**: 4~5단계 무채색 램프 + SVG 패턴(45°/135° 사선 빗금, 격자, 점묘, 가로/세로 줄무늬) + 날카로운 `0px` 모서리 + 모든 도형 외곽선.
- **평가원 조판 문법 내장**:
  - 사면 닫힌 박스 프레임(`box`)과 화살표 좌표축(`axes`), 안쪽/바깥쪽 대·소눈금, 점선 격자
  - 세로 쌓기 한글 축 제목(`기/온/차/이`, `폭/염/일/수`, `깊/이/(m)`), 축 끝 단위 표기(`(℃)`, `(mm)`, `(%)`), 테두리 단위 상자(`단위: %`)
  - 인라인 수식 표기(`*a*`, `m_V`, `10^{-2}`) 및 음수 부호(`−`)
  - 수선 점선(`dropline`), 지시선 라벨(`leader`), 테두리 범례 상자, 동심원 버블 크기 범례
  - 제목(`〈...〉`), 부제(`(가)`, `(나)`), 각주(`* ...`), 출처(`(기상청)`, `(통계청)`)

## 지원 차트 전체 (22종, 평가원 레퍼런스 35/35 편집형 100% 커버)

| 타입 | 대응 평가원 레퍼런스 유형 |
| --- | --- |
| `kice-combo` | 막대·선 복합 그래프(이중축 기후 그래프), 막대·점 복합 그래프, 범주별 점 비교 |
| `kice-bar` | 범주 비교 막대, 누적 막대·구성비 띠(가로/세로, 그룹/누적/100%, 해칭 패턴) |
| `kice-line` | 시계열·계열 비교선, 함수·관계 곡선, 파형·주기 곡선, 구간별 직선, 계단형, 고도·수심별 연직 분포선, 분광 곡선, 좌표 평면 범위 |
| `kice-scatter` | 산점도·좌표 표지, 크기 기호 산점도(동심원 크기 범례), 변화 경로·상태 순환선 |
| `kice-pyramid` | 좌우 대칭 막대·인구 피라미드(단일 및 다중 병렬 비교) |
| `kice-pie` | [원·도넛 기출 도판 34장과 편집 예제](../../examples/kice-pie/README.md): 단일·이중 링, 공유 범례가 있는 다중 도판, 분수와 원주 눈금 |
| `kice-phase` | 상평형·상 경계(삼중점·융해/기화/승화 곡선) |
| `kice-energy-level` | 에너지 준위·전이(수직 분수 수식 + 충돌 회피 지시선 + 전이 화살표) |
| `kice-polar` | 방사축·극좌표 그래프(단일 레이더 및 다중 선택지 ①~⑤) |
| `kice-contour` | 변수 평면의 등치선(무의존성 Marching Squares, 양/음 실선·점선, 구간 음영) |
| `kice-ts-diagram` | 수온·염분도(UNESCO EOS-80 해수 등밀도선 자동 계산 + 수괴 궤적) |
| `kice-wind-barb` | 풍향·풍속 관측 시계열(WMO/기상청 풍향 깃 + 운량 + 방위 표지) |
| `kice-spectrum` | 스펙트럼선 위치(방출·흡수 띠 + 파장 축 + 수직 점선 연결) |
| `kice-number-line` | 단일 수치축·구간 표지(선형/로그 1차원 축 + 다단 구간 띠 + 점선 확대 연결) |
| `kice-reaction-path` | 반응 경로·에너지 장벽(엔탈피·활성화 에너지 곡선 + 양방향 치수 화살표) |
| `kice-ternary` | 입체 좌표·세 지표 비교(3D 사투영 입방체 + 정삼각 도표) |
| `kice-area` | 누적 면적 그래프·질량비 곡선(단일·누적·100% + 강조점) |
| `kice-energy-band` | 에너지띠·띠 간격(전도띠·원자가 띠·전자/양공 + 물결 빛 화살표) |
| `kice-elevation-zone` | 단면 위 고도별 분포대(산악 사면 단면 + 경사 식생 경계) |
| `kice-treemap` | 비례 면적 분할도(무의존성 Squarified Treemap, 단일/병렬) |
| `kice-polarity-strip` | 연령축 줄무늬 구간(거리-연령 그래프 + 동기화된 고지자기 흑백 줄무늬) |
| `kice-panel` | 이종 그래프 병렬 패널(위 21종 리프 차트를 단일 SVG로 합성) |

## 빠른 사용법

```ts
import { renderKiceSvg } from "kice-chart";

const svg = renderKiceSvg({
  type: "kice-bar",
  orientation: "horizontal",
  layout: "stacked",
  title: "〈작물별 재배 면적〉",
  categories: ["경북", "전남", "경기"],
  series: [
    { label: "벼", values: [97, 156, 75], fill: "solid-mid" },
    { label: "A", values: [2, 18, 0], fill: "solid-dark" },
    { label: "B", values: [54, 17, 8], fill: "hatch-45" },
    { label: "C", values: [38, 45, 25], fill: "solid-white" },
  ],
  xAxis: { domain: [0, 250], step: 50, grid: true, unit: "(천 ha)" },
  legend: { position: "bottom", layout: "row" },
  leftNote: "(2020)",
  source: "(통계청)",
});
```

## 막대 도표를 원본 크기로 조판하기

[문항별 JSON 예제와 원본 비교 갤러리](../../examples/kice-bar/README.md)를 참고하세요. 기존 스펙은 그대로 쓸 수 있고, 정밀 배치가 필요할 때 아래 옵션을 추가합니다.

| 재현하려는 요소 | `kice-bar` 옵션 |
| --- | --- |
| 정확한 축 위치·막대 폭 | 원본 크기의 `width`, `height`, `plotRect: { x, y, w, h }`. `categoryBand.centers`는 플롯 시작점에서의 거리(px), `width`는 묶음 전체 폭입니다. `groupGap: 0`이면 계열끼리 붙습니다. |
| 일부 막대에만 수치·문구·무늬 | `series[].fills`와 `series[].labels`는 범주 순서입니다. 빈 문자열 라벨은 숨기고, `null` 값은 결측으로 처리합니다. `stackConnectors`로 인접 누적 막대의 내부 경계를 연결합니다. |
| 생략된 수치 범위 | `valueBreak: { domain: [22, 72.5], at: 0.56, gap: 5 }`. 작은 값 쪽에서 56% 위치에 끊어진 축을 배치합니다. 막대뿐 아니라 눈금·주석에도 같은 변환을 씁니다. |
| 범주 눈금·상단 눈금자 | `categoryTicks`, `categoryGroups`, `categoryBrackets`. 가로 막대의 `x2Axis`는 아래 절대량 축과 별도로 위 비율 축을 그립니다. |
| 과학 과목의 축 제목 | `yAxis.labelLayout: { orientation: "vertical", columns: ["빈도", "(상댓값)"] }` 또는 `labelLayout: { math: "\\frac{E_2}{E_1}" }`. |
| 여러 줄 범례 | `legend.columns`는 한 줄의 항목 수, `legend.origin`은 왼쪽 위 좌표입니다. 원본의 견본 크기와 줄 간격은 `swatchSize`, `rowHeight`로 지정합니다. |

## Upstream PR 워크플로우 (`Junhan2/ztd-charts`)

- `packages/kice-chart`: 평가원·수능 전용 레이어 (`origin/main`)
- `packages/ztd-charts`: upstream 본체와 경로 일치 유지
- 범용 기능(예: `printTheme`, SVG 패턴, 이중 Y축)을 PR로 올릴 때:
  ```bash
  git fetch upstream
  git checkout -b pr/print-theme upstream/main
  # packages/ztd-charts에 범용 기능만 커밋
  git push -u origin pr/print-theme
  gh pr create --repo Junhan2/ztd-charts --base main
  ```
