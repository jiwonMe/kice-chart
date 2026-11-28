# 구간별 직선·운동 그래프 예제 (`kice-line`)

`pnpm dev` → **구간별 직선·운동** 탭 또는 **무한 캔버스**에서 원본 PNG와 애니메이션·인터랙티브 SVG를 비교할 수 있습니다.

## 주요 확장 기능 (`kice-line`)

- **혼합 구간 보간 (`points[].segment`)**: 하나의 계열 안에서 직선(`linear`), 충돌 S곡선(`sigmoid`), 포물선(`quad` + `cp1`), 3차 베지에(`cubic` + `cp1, cp2`), 계단(`step-after`/`step-before`), 점선·실선 수직 도약(`jump-dashed`/`jump-solid`), `null` 불연속 간격을 자유롭게 조합합니다.
- **구간 치수 화살표 (`annotations[].kind = "span"`)**: `|← 2t_0 →|`, `→| t_0 |←`, `|← Ⅰ →|`, `|← 해양 지각 →|`과 점선 보조선(`guides: true`)을 선언적으로 배치합니다.
- **경계 제한 격자 (`gridBounds`)**: 열린 화살표 축(`frame: "axes"`)에서 점선 격자가 화살표 끝 여백으로 삐져나오지 않고 데이터 격자 경계에서 깔끔하게 멈춥니다.
- **부호 있는 `crossZero` 축 연동**: `dropline`과 `span` 보조선이 `y = 0` 가로축(`xAxisY`)에 정확히 닿도록 자동 정렬됩니다.
- **박스형 방향 축 지시자 (`axisIndicators`)**: 지구과학 단면·연령 프로파일의 `연령 ↓`, `↑ 연령`, `거리 →`, 상단 모서리 `X`/`Y` 표지를 지원합니다.
