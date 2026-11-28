# Related bar figures

[`inventory.json`](inventory.json) maps **20 original PNGs** to the renderer appropriate for their bar portion. Resolve `folder/source` beneath the local `references/01_데이터·함수·통계 그래프/` directory (Unicode normalization can vary by filesystem). `full` means the entire figure is a chart; `crop` means only the described panel(s) are in scope. Each entry links its editable chart(s) in `specs`, in panel order. No map, answer choices, or standalone temperature plots were redrawn.

| Original reference folder | PNGs | Bar portion | New JSONs (whole / crop) |
| --- | ---: | --- | ---: |
| 막대·선 복합 그래프 | 6 | 5 combos; 1 independent grouped bar panel | 3 / 6 |
| 막대·점 복합 그래프 | 12 | 9 combos; 2 independent precipitation panels and 1 population bar + longitude table | 0 / 17 |
| 좌우 대칭 막대·인구 피라미드 | 2 | 1 categorical mirrored pair chart; 1 three-panel age pyramid | 2 / 0 |

## Reading the fixtures

[`specs/`](specs/) contains 28 directly renderable specs for the 20 source figures. [`crops.json`](crops.json) keys their **source** rectangles `[x, y, width, height]` in original PNG pixels by spec basename. These are viewports, not extra source images. Whole-image entries use the full PNG dimensions. The crop of 2023-SEP-hangukji-Q12 includes the chart furniture but not the map panel (the title and some map whitespace share the same source columns).

- **2023-JUN-segyeji-Q12**: the connected line uses the left scale; the stacked shares use the right percent scale. Shares were read from cumulative band boundaries (plot y=43…311), then differenced. The dark top band is only about one pixel thick: its share is approximate, not an official statistic.
- **2026-SEP-hangukji-Q12**: 12 signed monthly pairs, read against the two zero-aligned scales. The square temperature marks are connected. Rainfall is measured in mm, not °C.
- **2023-JUN-segyeji-Q16**: grouped January/July bars with corresponding open/filled dots over the *individual bars*. Pixel readings use y=218 as zero; 180 pixels span 20 °C or 300 mm. Only the left plot is transcribed; the shared explanatory notes below the two panels are outside the crop.
- **2023-SEP-hangukji-Q12**: the age shares are stacked (0…100% at y=312…66). Apartment share is a fourth observation, not a fourth stack segment. Legend items are reflowed for readability.
- **2024-JUN-hangukji-Q11**: the slash is a plot-wide double wave, not an ordinary continuous 0–35 °C axis. Marks were read against the *upper* linear ticks. The hidden interval endpoints are not printed; `valueBreak` approximates the printed break position, not a measured interval.
- **2025-CSAT-segyeji-Q19**: the crop is only the right-hand signed precipitation bar chart. Bar tips were read against the 50 mm grid; no temperature dots have been superimposed.
- **2026-JUN-sahoe-Q12**: exact printed A/B/C percentages and time labels; the hatched row identifies B on both sides. There are no age or sex axes.

Only the categorical mirrored figure prints all mark values. Elsewhere the JSON numbers are **graphical estimates from the original ticks and marks**, not exact source datasets. The unlabeled economics levels in 2023-CSAT-kyungje-Q19 use relative drawing heights only. For three- and four-panel climate references each crop has its own spec and scale. The age-pyramid example uses bar widths read against the shared percentage axis.
