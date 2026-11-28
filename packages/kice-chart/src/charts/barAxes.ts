import { renderCategoryXAxis, resolveFrameSides, type PlotRect } from "../core/frame";
import { registerAxisArrowMarker } from "../core/patterns";
import { scaleBand, type BandScale } from "../core/scale";
import { crisp, el, type DefsRegistry, type SvgElement } from "../core/svg";
import { richText } from "../core/text";
import type { KiceTheme } from "../core/theme";
import type { KiceBarSpec } from "../spec/types";

export function barBands(spec: KiceBarSpec, plot: PlotRect): BandScale {
  const horizontal = spec.orientation === "horizontal";
  const range: [number, number] = horizontal ? [plot.y, plot.y + plot.h] : [plot.x, plot.x + plot.w];
  const auto = scaleBand(spec.categories, range, horizontal ? 0.36 : 0.42, horizontal ? 0.28 : 0.32);
  const band = spec.categoryBand;
  if (!band) return auto;
  const bandwidth = band.width ?? auto.bandwidth;
  const center = (key: string) => {
    const offset = band.centers?.[auto.indexOf(key)];
    return offset === undefined ? auto.center(key) : range[0] + offset;
  };
  return Object.assign((key: string) => {
    const c = center(key);
    return c === undefined ? undefined : c - bandwidth / 2;
  }, { ...auto, bandwidth, center, step: Math.max(auto.step, bandwidth) });
}

export function axisLine(x1: number, y1: number, x2: number, y2: number, theme: KiceTheme, width = theme.stroke.axis): SvgElement {
  return el("line", { x1: crisp(x1), y1: crisp(y1), x2: crisp(x2), y2: crisp(y2), stroke: theme.ink, "stroke-width": width });
}

export function categoryLabelOffset(spec: KiceBarSpec, theme: KiceTheme): number {
  if (spec.categoryLabelOffset !== undefined) return spec.categoryLabelOffset;
  if (spec.orientation === "horizontal") return 8;
  return (spec.plotRect ? Math.max(13, theme.fontSize.tick * 0.75) : 13) + (spec.categoryBrackets && !spec.axisMode ? 5 : 0);
}

export function barCategoryAxes(spec: KiceBarSpec, scale: BandScale, plot: PlotRect, theme: KiceTheme, defs: DefsRegistry, categoryLabelWidth: number) {
  const horizontal = spec.orientation === "horizontal";
  const axis = horizontal ? spec.yAxis : spec.xAxis;
  const frame = spec.axisMode ? "none" : spec.frame ?? "box";
  const bottom = plot.y + plot.h;
  const labelOffset = categoryLabelOffset(spec, theme);
  const nodes: SvgElement[] = [];
  const grid: SvgElement[] = [];
  const brackets = !horizontal && spec.categoryBrackets && !spec.axisMode;
  const placement = spec.categoryTicks ?? (horizontal ? (spec.categorySeparators === false ? "none" : "boundary") : "center");
  const dir = axis?.tickDir ?? (resolveFrameSides(frame) || horizontal || spec.categoryTicks ? "in" : "none");
  const tickLen = horizontal ? 4 : 3.2;
  const tick = (pos: number) => {
    if (spec.axisMode || dir === "none") return;
    const out = dir === "cross" || dir === "out" ? tickLen : 0;
    const inside = dir === "cross" || dir === "in" ? tickLen : 0;
    nodes.push(horizontal
      ? axisLine(plot.x - out, pos, plot.x + inside, pos, theme, theme.stroke.tick)
      : axisLine(pos, bottom - inside, pos, bottom + out, theme, theme.stroke.tick));
  };

  if (horizontal && frame === "axes") {
    const line = axisLine(plot.x, bottom, plot.x, plot.y - (axis?.arrow === false ? 0 : 10), theme);
    if (axis?.arrow !== false) line.attrs["marker-end"] = `url(#${registerAxisArrowMarker(defs, theme)})`;
    nodes.push(line);
  } else if (!horizontal) {
    // Shared renderer supplies text (including Korean columns), units, titles and the open-axis shaft.
    const plainMeasured = !!spec.plotRect && frame === "axes" && axis?.arrow === false;
    if (plainMeasured) nodes.push(axisLine(plot.x, bottom, plot.x + plot.w, bottom, theme));
    nodes.push(...renderCategoryXAxis({ scale, axis: { ...axis, tickDir: "none" }, frame: plainMeasured ? "none" : frame, plot, theme, defs,
      labels: spec.categoryLabels, labelOffset: labelOffset - 13,
      separators: !spec.axisMode && !spec.categoryTicks && spec.categorySeparators,
    }));
  }

  spec.categories.forEach((key, i) => {
    const center = scale.center(key)!;
    if (horizontal && !axis?.hideLabels) {
      const label = spec.categoryLabels?.[i] ?? key;
      const right = plot.x - labelOffset;
      const lines = label.split("\n");
      lines.forEach((line, j) => nodes.push(richText(line, {
        x: right, y: center + (j - (lines.length - 1) / 2) * theme.fontSize.axisLabel * 1.12,
        anchor: "end", baseline: "central", size: theme.fontSize.axisLabel, voice: axis?.labelVoice ?? "gothic", theme,
      })));
    }
    if (placement === "center") tick(center);
    if (brackets) {
      const half = Math.min(scale.step, scale.bandwidth * (spec.barWidthRatio ?? 1)) / 2;
      nodes.push(el("path", { d: `M ${crisp(center - half)} ${crisp(bottom + 2)} v 3 H ${crisp(center + half)} v -3`,
        fill: "none", stroke: theme.ink, "stroke-width": theme.stroke.tick }));
    }
    if (i + 1 < spec.categories.length) {
      const boundary = (center + scale.center(spec.categories[i + 1])!) / 2;
      if (placement === "boundary") tick(boundary);
      const divider = spec.categoryDividers || spec.categoryGroups?.some(g => g.divider && g.last === i);
      if (!spec.axisMode && divider) grid.push(horizontal
        ? axisLine(plot.x, boundary, plot.x + plot.w, boundary, theme, theme.stroke.tick)
        : axisLine(boundary, plot.y, boundary, bottom, theme, theme.stroke.tick));
    }
  });
  for (const group of spec.categoryGroups ?? []) {
    const first = scale.center(spec.categories[group.first]);
    const last = scale.center(spec.categories[group.last]);
    if (first === undefined || last === undefined) continue;
    if (!axis?.hideLabels) nodes.push(richText(group.label, {
      x: horizontal ? plot.x - labelOffset - categoryLabelWidth - 8 : (first + last) / 2,
      y: horizontal ? (first + last) / 2 : plot.y - 12,
      anchor: horizontal ? "end" : "middle", size: theme.fontSize.axisLabel, voice: axis?.labelVoice, theme,
    }));
  }
  return { axis: nodes, grid };
}
