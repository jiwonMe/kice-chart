# 원·도넛 그래프 원본 대조

`pnpm dev` → **원·도넛** 탭. 파일 이름의 문항 ID로 검색한 다음 원본 PNG와 편집 가능한 SVG를 나란히 보거나 겹쳐 본다. JSON을 `renderKiceSvg(spec)`에 직접 전달해도 된다. 원본 PNG는 렌더링에 사용하지 않는다.

## 범위와 수치

원본 폴더의 **34장**(경제 3, 사회·문화 4, 세계지리 3, 정치와 법 1, 지구과학 7, 한국지리 4, 화학 12)에 대응하는 JSON은 **36개**다. 한 장에 여러 원이 있으면 기본적으로 같은 좌표계와 범례를 공유한다. 예외는 다음과 같다.

- [2023-JUN-sahoe-Q20-F01](2023-JUN-sahoe-Q20-F01.json): 두 원과 제목이 있는 도표 부분만 재현한다. 말풍선·인물·발문·아래의 지표 정의식은 제외했다.
- `2027-CSAT-hangukji-Q09-F01`: 지도에 붙은 [북서](2027-CSAT-hangukji-Q09-F01--nw.json)·[남서](2027-CSAT-hangukji-Q09-F01--sw.json)·[동쪽](2027-CSAT-hangukji-Q09-F01--east.json) 도넛을 각각의 편집 가능한 예제로 제공한다. 지도·연결선·공유 범례와 출처는 크롭 밖이다. `crops.json`의 좌표는 원본 기준 `[x, y, 폭, 높이]`다.
- 명시된 백분율·분수·라벨은 도판에서 전사했다. **인쇄된 값이 없는** 에너지원/수출액 도넛과 지질 시대별 외부 링 등의 `value`는 각도를 재현하기 위한 추정 가중치다. 공식 통계로 해석하지 않는다. 숫자가 없는 조각에 추정 백분율을 출력하지 않는다.
- 표에서 잘라 낸 화학 그림은 원본에 보이는 구획선만 표시하며 표 전체를 복원하지 않는다. 정치와 법 그림의 각주에서는 무늬 범례의 설명을 텍스트로 요약했다. 글꼴과 래스터화 결과까지 픽셀 일치하는 것은 아니다.

## 예제를 편집할 때

```ts
const spec = {
  type: "kice-pie",
  slices: [
    { label: "A", value: 2, displayValue: "$\\frac{2}{5}$", fill: "solid-white" },
    { label: "B", value: 3, displayValue: "$\\frac{3}{5}$", fill: "solid-white" },
  ],
} satisfies KicePieSpec;
```

- **서체는 위치가 아니라 라벨의 역할에 맞춘다.** `labelVoices: { slice: "gothic", center: "gothic" }`로 조각(안쪽·바깥 지시선 포함)과 도넛 중앙의 한글을 고딕으로 지정한다. `heading`, `below`도 따로 지정할 수 있다. [에너지원 예제](2026-JUN-segyeji-Q15-F01.json)에서는 같은 링의 `(가)` 같은 기호만 `slices[].labelVoice: "serif"`로 유지한다. 문서 하단 설명과 출처에는 `captionVoice`, `sourceVoice`를 사용한다. 숫자와 수식의 글꼴은 바뀌지 않는다.
- **각도와 표기를 분리한다.** `value`는 해당 링 안에서 정규화되는 가중치다. `displayValue`로 줄바꿈·원문자·한 줄 단위 TeX를 지정한다. 빈 문자열은 라벨을 숨긴다. `startAngle`은 12시를 기준으로 시계 방향 각도다.
- **한 개와 여러 개가 같은 원을 사용한다.** `KicePieSpec`은 기존 단일 `slices` API다. `KicePiePlateSpec`에서는 같은 `type: "kice-pie"`에 `slices` 대신 `plots: KicePiePlot[]`를 쓴다. [같은 범례를 쓰는 3개 도넛](2027-SEP-hangukji-Q11-F01.json)처럼 모든 원이 문서의 제목·각주·범례를 공유한다.
- **가급적 자동 배치하고 필요한 것만 측정한다.** 원의 `center`는 캔버스 기준 px, `radius`는 바깥 반지름이다. `labelAt`과 `leader`의 각 점은 **해당 조각의 중심 기준** px이다. `anchor`로 긴 외부 라벨을 왼쪽이나 오른쪽에 고정한다. [꺾인 지시선](2024-SEP-earth1-Q10-F01.json) 참고.
- **이미 있는 의미를 조각으로 위장하지 않는다.** `divisions`는 원주 눈금의 개수이지 데이터 개수가 아니다([화학 예제](2026-CSAT-chem1-Q09-F01.json)). `rules`는 캔버스 구획선이다. `explode`는 조각만 떼고, `depth`는 앞쪽 바깥 벽과 구멍 안쪽 벽을 표시한다([두께가 있는 도넛](2024-JUN-earth2-Q12-F02.json)).
- **이중 링**은 `slices`와 `outerSlices`를 각각 정규화한다. `ringBoundaryRatio`는 두 링의 경계, `innerRadiusRatio`는 구멍의 반지름(모두 바깥 반지름 대비 비율)이다. 포함 관계를 나타낼 때는 [지질 시대 예제](2027-CSAT-earth2-Q10-F02.json)처럼 안쪽 조각의 비율과 바깥쪽 하위 조각들의 합을 맞춘다.
