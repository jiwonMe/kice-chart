# 산점도·좌표 표지 예제 (`kice-scatter`)

`pnpm dev` → **산점도·좌표** 탭 또는 **무한 캔버스**에서 원본 PNG와 애니메이션·인터랙티브 SVG를 비교할 수 있습니다.

## 주요 확장 기능 (`kice-scatter`)

- **모듈화 아키텍처**: `charts/scatter/{axes,paths,layout}.ts` + `spec/validateScatter.ts` + `react/KiceScatterChart.tsx`
- **배경 점군 분리 (`series[].interactive: false`)**: H-R 색등급도(`2027-CSAT-earth2-Q16-F01`)처럼 수백 개의 배경 별 점군을 부드럽게 표시하면서도 호버·키보드 탐색은 기준점(`S`)에 집중합니다.
- **4사분면 양방향 축**: `xAxis.crossZero + arrowStart`, `yAxis.crossZero + arrowStart`로 경제 4사분면 좌표 평면을 지원합니다.
- **경계 제한 격자(`gridBounds`)·이중 축(`y2Axis`)·로그/반전 축**: 물리·화학·지구과학·지리·경제 96종 기출 패턴을 포괄합니다.
- **경로 순서 애니메이션 & 실시간 좌표 십자선**: `connect: true` 경로는 `animatedDashArray`로 선언 순서대로 그려지며, 점 호버 시 X/Y축으로 향하는 실시간 점선 십자선과 SVG 규칙 툴팁이 표시됩니다.
