# 평가원 막대 도판 재현

문항 ID로 파일을 찾아 JSON을 `renderKiceSvg(spec)`에 넘기면 됩니다. 원본 이미지를 SVG에 넣는 방식이 아닙니다. 수치, 막대 폭, 해칭, 축, 범례, 주석을 각각 수정할 수 있습니다.

| 폴더 | 대응 원본 | 예시 |
| --- | --- | --- |
| [comparison](comparison/) | 범주 비교 막대 (101장으로 분류됨) | [기호 눈금과 점선 투영](comparison/2027-CSAT-chem1-Q16-F01.json) · [생략축과 서로 다른 회색 막대](comparison/2027-JUN-earth2-Q05-F02.json) |
| [composition](composition/) | 누적 막대·구성비 띠 (54장으로 분류됨) | [작물별 재배 면적: 절대량 누적](composition/2023-JUN-hangukji-Q13-F01.json) · [구성비 경계 연결](composition/2026-JUN-segyeji-Q16-F01.json) |
| [related](related/) | 막대·선 복합 6장, 막대·점 복합 12장, 좌우 대칭 막대·인구 피라미드 2장 | [계열별 이중축](related/specs/2023-JUN-segyeji-Q12-F01.json) · [좌우 범주 비교](related/specs/2026-JUN-sahoe-Q12-F01.json) |

## 원본과 비교하기

저장소 루트에서:

```sh
pnpm --filter kice-chart build
node examples/kice-bar/gallery.mjs
```

생성된 **`test-results/kice-bar/index.html`**을 엽니다. 문항 ID로 검색하고 원본과 SVG를 나란히 보거나 50% 투명도로 겹쳐 볼 수 있습니다. 도판 이름을 누르면 편집용 JSON, SVG 링크를 누르면 원래 크기의 단독 SVG가 열립니다. 다른 출력 디렉터리를 쓰려면 스크립트에 경로를 인자로 전달하세요. 원본 비교에는 로컬 `references/` 폴더가 필요하지만 SVG 생성에는 필요하지 않습니다.

## 판독 기준

- 원본에 인쇄된 값은 그대로, 수치가 없는 막대는 끝점과 눈금을 기준으로 전사했습니다. 데이터 라벨이 없는 상대 높이나 생략 구간 경계는 **그림 재현용 추정값**이지 공식 통계나 문제의 정답이 아닙니다.
- 한 PNG에 여러 도표가 있으면 패널을 나눌 수 있습니다. `crops*.json`은 원본에서의 비교 영역 `[x, y, width, height]`입니다. 지도·삽화·발문까지 그렸다는 의미는 아닙니다.
- 범주 비교 폴더의 `2026-JUN-kyungje-Q17-F01`과 `2026-SEP-kyungje-Q07-F01`은 실제로 점 좌표/변화 경로이며 막대를 덧그리지 않습니다. 복합 패널의 표·선·면적 그림도 해당 렌더러를 사용합니다.
- 글꼴은 호스트의 한글·수식 폰트로 대체될 수 있습니다. 폰트, 안티앨리어싱, 원본 스캔 상태까지 포함한 픽셀 일치를 보장하지 않습니다.
