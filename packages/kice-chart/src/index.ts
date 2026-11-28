/**
 * kice-chart — Zero-dependency print-first TypeScript chart library
 * covering all 35 Korean CSAT (수능) & KICE mock exam statistical and scientific chart categories.
 */

export { renderKiceChart, renderKiceSvg, type RenderKiceOptions, type RenderKiceResult } from "./spec/render";
export { validateKiceSpec, KICE_CHART_TYPES, type KiceValidationIssue, type KiceValidationResult } from "./spec/validate";

export {
  kicePrintTheme,
  kiceGothicTheme,
  kiceThemes,
  resolveKiceTheme,
  KICE_SERIF_FONT,
  KICE_MATH_FONT,
  KICE_GOTHIC_FONT,
  KICE_HANGUL_SERIF_FONT,
  KICE_HANGUL_GOTHIC_FONT,
  type KiceFontVoice,
  type KiceTheme,
  type KiceThemePreset,
} from "./core/theme";

export {
  DEFAULT_BAR_FILLS,
  DEFAULT_LINE_STYLES,
  DEFAULT_MARKER_SHAPES,
  lineDashArray,
  resolveFill,
  renderMarker,
  registerArrowMarker,
  registerAxisArrowMarker,
  registerStartArrowMarker,
  renderWavyArrow,
  type KiceFillStyle,
  type KiceLineStyle,
  type KiceMarkerShape,
} from "./core/patterns";

export { el, rawSvg, isSvgElement, crisp, n, escXml, serializeSvg, DefsRegistry, type SvgElement, type SvgRaw, type SvgChild, type SvgAttrValue } from "./core/svg";
export { scaleLinear, scaleLog, scaleBand, niceStep, niceDomain, ticksFor, minorTicksBetween, extent, type LinearScale, type BandScale } from "./core/scale";
export { formatKiceNumber, measureText, stripMarkup, isCircledSymbol, richText, renderCircledJamo, renderMathFraction, verticalStackText, splitVerticalStackLines } from "./core/text";
export {
  extractTex,
  texToKiceInline,
  estimateTexSize,
  renderBuiltinTex,
  renderMath,
  createMathJaxRenderer,
  createKatexRenderer,
  type KiceMathRenderContext,
  type KiceMathBox,
  type KiceResolvedMath,
  type KiceMathRenderer,
  type MathJaxTex2Svg,
  type MathJaxRendererOptions,
  type KatexLike,
  type KatexRendererOptions,
} from "./core/math";
export { layoutVerticalColumn, hasCustomAxisTitle, resolveAxisTitle, type VerticalColumnMetrics, type VerticalColumnOptions } from "./core/axisTitle";

export {
  renderKiceCombo,
  computeKiceComboLayout,
  type RenderChartResult,
  type KiceComboLayout,
  type KiceComboBarSeg,
  type KiceComboLinePoint,
  type KiceComboLineSeriesLayout,
} from "./charts/combo";
export {
  renderKiceBar,
  computeKiceBarLayout,
  type KiceBarLayout,
  type KiceBarSegment,
  type KiceBarConnector,
} from "./charts/bar";
export {
  renderKiceLine,
  computeKiceLineLayout,
  animatedDashArray,
  compileSeriesGeometry,
  expandWavePoints,
  resolveSeriesPoints,
  sampleSeriesAtDataX,
  sampleSeriesAtDataY,
  type KiceLineLayout,
  type KiceLineSeriesLayout,
  type KiceLineTimedMarker,
  type KiceLineStop,
  type KiceLineStopEntry,
  type CompiledSeriesGeometry,
  type CompiledLineRun,
  type CompiledSegment,
  type CompiledJump,
  type ResolvedLinePoint,
} from "./charts/line";
export {
  renderKiceScatter,
  computeKiceScatterLayout,
  compileScatterTrajectory,
  type KiceScatterLayout,
  type KiceScatterSeriesLayout,
  type KiceScatterPointLayout,
  type CompiledScatterTrajectory,
  type CompiledScatterPathPiece,
} from "./charts/scatter";
export {
  renderKicePyramid,
  computeKicePyramidLayout,
  type KicePyramidLayout,
  type KicePyramidPanelLayout,
  type KicePyramidBar,
} from "./charts/pyramid";
export {
  renderKicePie,
  computeKicePieLayout,
  type KicePieLayout,
  type KicePiePlotLayout,
  type KicePieSliceLayout,
} from "./charts/pie";
export { renderKicePhase, computeKicePhaseLayout, type KicePhaseLayout, type KicePhaseCurveLayout, type KicePhasePointLayout } from "./charts/phase";
export { renderKiceEnergyLevel, computeKiceEnergyLevelLayout, type KiceEnergyLevelLayout, type KiceEnergyLevelRowLayout, type KiceEnergyTransitionLayout } from "./charts/energyLevel";
export { renderKicePolar, computeKicePolarLayout, type KicePolarLayout, type KicePolarPanelLayout, type KicePolarSeriesLayout } from "./charts/polar";
export { renderKiceContour, computeKiceContourLayout, type KiceContourLayout, type KiceContourLevelLayout } from "./charts/contour";
export { renderKiceTSDiagram, computeKiceTSDiagramLayout, seawaterSigmaT, type KiceTSDiagramLayout, type KiceTSSeriesLayout, type KiceTSPointLayout } from "./charts/tsDiagram";
export { renderKiceWindBarb, renderWindBarbGlyph } from "./charts/windBarb";
export { renderKiceSpectrum } from "./charts/spectrum";
export { renderKiceNumberLine } from "./charts/numberLine";
export { renderKiceReactionPath } from "./charts/reactionPath";
export { renderKiceTernary } from "./charts/ternary";
export { renderKiceArea } from "./charts/area";
export { renderKiceEnergyBand } from "./charts/energyBand";
export { renderKiceElevationZone } from "./charts/elevationZone";
export { renderKiceTreemap } from "./charts/treemap";
export { renderKicePolarityStrip } from "./charts/polarityStrip";
export { renderKiceTable } from "./charts/table";
export { renderKicePanel, renderLeafChart } from "./charts/panel";

export { KICE_TAXONOMY, type KiceCategoryMapping } from "./catalog/taxonomy";

export type {
  KiceChartSpec,
  KiceLeafSpec,
  KiceBaseSpec,
  KiceFrameSides,
  KiceFrameStyle,
  KiceTickSpec,
  KiceAxisSpec,
  KiceAxisLabelLayout,
  KiceAxisTitleBox,
  KiceAxisTitleRenderContext,
  KiceAxisTitleRenderer,
  KiceLegendPosition,
  KiceLegendItem,
  KiceLegendSpec,
  KiceMeasuredLegendSpec,
  KiceAnnotation,
  KiceDropLineAnnotation,
  KiceReferenceLineAnnotation,
  KiceBandAnnotation,
  KiceTextAnnotation,
  KiceComboSpec,
  KiceComboBarSeries,
  KiceComboLineSeries,
  KiceBarSpec,
  KiceBarSeries,
  KiceBarValueBreak,
  KiceLineSpec,
  KiceLineSeries,
  KiceWaveConfig,
  KiceLineSegmentKind,
  KiceBoxAxisIndicators,
  KiceXYPoint,
  KiceScatterSpec,
  KiceScatterSeries,
  KiceScatterPoint,
  KiceSizeLegendSpec,
  KicePyramidSpec,
  KicePyramidRow,
  KicePyramidPanel,
  KicePieSpec,
  KicePieSlice,
  KicePiePlot,
  KicePiePlateSpec,
  PiePoint,
  KicePhaseSpec,
  KicePhaseCurve,
  KicePhaseRegionLabel,
  KiceEnergyLevelSpec,
  KiceEnergyLevelItem,
  KiceEnergyTransition,
  KicePolarSpec,
  KicePolarSeries,
  KicePolarPanel,
  KiceContourSpec,
  KiceContourLine,
  KiceTSDiagramSpec,
  KiceWindBarbSpec,
  KiceWindObservation,
  KiceSpectrumSpec,
  KiceSpectrumStrip,
  KiceNumberLineSpec,
  KiceNumberLineBand,
  KiceReactionPathSpec,
  KiceReactionCurve,
  KiceTernarySpec,
  KiceTernaryPoint,
  KiceAreaSpec,
  KiceAreaSeries,
  KiceEnergyBandSpec,
  KiceEnergyBandColumn,
  KiceElevationZoneSpec,
  KiceElevationZoneBand,
  KiceTreemapSpec,
  KiceTreemapItem,
  KiceTreemapPanel,
  KicePolarityStripSpec,
  KicePolarityInterval,
  KiceTableSpec,
  KicePanelSpec,
  KiceArrowAnnotation,
  KiceSpanAnnotation,
  KiceEventAnnotation,
} from "./spec/types";
