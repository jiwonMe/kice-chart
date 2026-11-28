# 범주 비교 막대 · source index

[**inventory.json**](inventory.json) indexes **all 101 source PNGs**: source ID, repository-relative PNG path, original pixel size, contact-sheet location, figure description, and spec filenames. There are **119 editable specs for 99 sources** (including the coordinator and geography contributions). A panel counts as a spec, not a new source. The two economics figures `2026-JUN-kyungje-Q17-F01` and `2026-SEP-kyungje-Q07-F01` show points/drop lines and a directed time path respectively. They are indexed without invented bar charts.

Open a year-prefixed JSON file to edit the actual chart. `plotRect` and `categoryBand` use pixels in the **spec canvas**, not normalized coordinates. For a panel or excerpt, `crops.json` and `crops-geography.json` map its filename stem to `[left, top, width, height]` in the **original PNG**. No crop entry means the full PNG. Panels may omit shared titles, legends, or notes outside the crop; maps, tables, cartoons, and background text are generally not redrawn.

### Useful comparisons

| Spec | What to inspect |
|---|---|
| [Three countries](2025-JUN-sahoe-Q10-F01.json) | Horizontal grouped bars with dots and two gray fills; legend to the right of the 70% mark. |
| [Potassium and uranium](2024-CSAT-earth2-Q05-F01.json) | Components on opposite sides of a broken scale; legend order is the reverse of stacking order. |
| [Relative heartbeat counts](2026-CSAT-biology1-Q03-F01.json) | Open axes and a two-column Korean title. Compare [frequency](2023-SEP-biology1-Q20-F01.json), whose qualifier goes *below* the title. |
| [Reserve ratios](2027-JUN-earth2-Q05-F01.json) · [companion](2027-JUN-earth2-Q05-F02.json) | Four shades within a single series, printed decimal labels, then a broken axis. |
| [Signed enthalpy](2024-SEP-chem2-Q12-F01.json) | Formula labels on opposite sides of zero, symbolic guides, and a break on the negative side. Only the value spine and the crossed bar carry a wave. |
| [Generation comparison](2027-JUN-sahoe-Q10-F01.json) | Baseline only, hatched series, numbers above each bar. |

### What the numbers mean

Use the inventory's `values` and `gaps` fields where provided. **Printed values** are transcribed labels. **Tick-aligned** values read a bar ending at a tick or guide. **Estimated** values are visual readings, not underlying datasets. Many science diagrams give only zero, an ordinal comparison, or symbolic levels: the spec numbers then encode *geometry only* (often the height in source pixels). Break endpoints are also illustrative when not printed; do not infer a chemical or biological measurement from them.

The specs aim to preserve bar positions, widths, tones, order, signs, and label content. They are not pixel-identical facsimiles. Korean/Latin font metrics, stipple and hatch spacing, subscripts, guide lengths, legend swatches, and some arrows / local breaks differ. A rendered SVG passing validation is not a visual-fidelity certification.

### Reproduce the sheets

From the repository root, with the local `references/` corpus and Python + Pillow installed:

```sh
python3 examples/kice-bar/comparison/contact-sheets.py
```

This writes twelve numbered 3×3 source sheets under `test-results/bar-contact-sheets/`; `slot` is 1-based, left to right, top to bottom. The PNGs are local reference material, not embedded in the specs. To compare renders with their source crops, use the [offline gallery script](../gallery.mjs) after building the current `kice-chart` package.
