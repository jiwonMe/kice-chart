import { useId, useMemo } from "react";
import { renderLeafChart } from "../charts/panel";
import { buildKiceChromeNodes, measureChrome } from "../core/frame";
import { DefsRegistry } from "../core/svg";
import { resolveKiceTheme } from "../core/theme";
import type { KiceLeafSpec, KicePanelSpec } from "../spec/types";
import { KiceBarChart } from "./KiceBarChart";
import { KiceComboChart } from "./KiceComboChart";
import { KiceContourChart } from "./KiceContourChart";
import { KiceEnergyLevelChart } from "./KiceEnergyLevelChart";
import { KiceLineChart } from "./KiceLineChart";
import { KicePhaseChart } from "./KicePhaseChart";
import { KicePieChart } from "./KicePieChart";
import { KicePolarChart } from "./KicePolarChart";
import { KicePyramidChart } from "./KicePyramidChart";
import { KiceScatterChart } from "./KiceScatterChart";
import { KiceTSDiagramChart } from "./KiceTSDiagramChart";
import { SvgAstList } from "./svgAst";
import type { KiceBaseReactProps } from "./types";

export interface KicePanelChartProps extends KiceBaseReactProps {
  spec: KicePanelSpec;
}

const INTERACTIVE_LEAF_TYPES = new Set<KiceLeafSpec["type"]>([
  "kice-bar",
  "kice-pyramid",
  "kice-combo",
  "kice-pie",
  "kice-line",
  "kice-scatter",
  "kice-phase",
  "kice-energy-level",
  "kice-polar",
  "kice-ts-diagram",
  "kice-contour",
]);

export function hasInteractivePanelChild(spec: KicePanelSpec): boolean {
  return spec.panels.some((child) => INTERACTIVE_LEAF_TYPES.has(child.type));
}

export function KicePanelChart(props: KicePanelChartProps) {
  const { spec, idPrefix, mathRenderer, axisTitleRenderer, className, style, ...rest } = props;
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix ?? `kc-${autoId}`;

  const layout = useMemo(() => {
    const theme = resolveKiceTheme(spec.theme);
    const pad = spec.padding ?? 10;
    const gap = spec.gap ?? 20;
    const cols = Math.max(1, spec.columns ?? spec.panels.length);
    const chrome = measureChrome(spec, theme);

    const children = spec.panels.map((child, idx) => {
      const mergedTheme =
        mathRenderer || axisTitleRenderer
          ? {
              ...resolveKiceTheme(child.theme ?? spec.theme),
              ...(mathRenderer ? { mathRenderer } : {}),
              ...(axisTitleRenderer ? { axisTitleRenderer } : {}),
            }
          : child.theme ?? spec.theme;
      const childSpec: KiceLeafSpec = {
        ...child,
        theme: mergedTheme,
        padding: child.padding ?? 8,
      };
      const measured = renderLeafChart(childSpec, new DefsRegistry(`${prefix}-m${idx}`), true);
      return { spec: childSpec, width: measured.width, height: measured.height, idx };
    });

    const rows = Math.ceil(children.length / cols);
    const colWidths = new Array<number>(cols).fill(0);
    const rowHeights = new Array<number>(rows).fill(0);

    children.forEach((r, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      colWidths[col] = Math.max(colWidths[col], r.width);
      rowHeights[row] = Math.max(rowHeights[row], r.height);
    });

    const totalW = spec.width ?? pad * 2 + colWidths.reduce((a, b) => a + b, 0) + gap * Math.max(0, cols - 1);
    const contentH = rowHeights.reduce((a, b) => a + b, 0) + gap * Math.max(0, rows - 1);
    const totalH = spec.height ?? pad * 2 + chrome.topTitleH + contentH + chrome.bottomFooterH;

    const placed: { spec: KiceLeafSpec; dx: number; dy: number; width: number; height: number; idx: number }[] = [];
    let curY = pad + chrome.topTitleH;
    for (let row = 0; row < rows; row++) {
      let curX = pad;
      for (let col = 0; col < cols; col++) {
        const idx = row * cols + col;
        const item = children[idx];
        if (item) {
          const dx = curX + (colWidths[col] - item.width) / 2;
          const dy = curY;
          placed.push({ ...item, dx, dy });
        }
        curX += colWidths[col] + gap;
      }
      curY += rowHeights[row] + gap;
    }

    const chromeNodes = buildKiceChromeNodes({ width: totalW, height: totalH, spec, theme, embedded: false });
    return { theme, totalW, totalH, placed, chromeNodes };
  }, [spec, prefix, mathRenderer, axisTitleRenderer]);

  return (
    <div
      className={`kc-root kc-panel${className ? ` ${className}` : ""}`}
      style={{
        position: "relative",
        display: "inline-block",
        width: layout.totalW,
        maxWidth: "100%",
        aspectRatio: `${layout.totalW} / ${layout.totalH}`,
        background: layout.theme.paper,
        ...style,
      }}
    >
      <svg
        className="kc-svg"
        xmlns="http://www.w3.org/2000/svg"
        width={layout.totalW}
        height={layout.totalH}
        viewBox={`0 0 ${layout.totalW} ${layout.totalH}`}
        aria-hidden="true"
        style={{ width: "100%", height: "100%", display: "block", pointerEvents: "none" }}
      >
        <SvgAstList nodes={layout.chromeNodes.header} />
        <SvgAstList nodes={layout.chromeNodes.footer} />
      </svg>
      {layout.placed.map((item) => {
        const childPrefix = `${prefix}-p${item.idx}`;
        const childStyle = {
          position: "absolute" as const,
          left: `${(item.dx / layout.totalW) * 100}%`,
          top: `${(item.dy / layout.totalH) * 100}%`,
          width: `${(item.width / layout.totalW) * 100}%`,
          height: `${(item.height / layout.totalH) * 100}%`,
        };
        const common = {
          ...rest,
          idPrefix: childPrefix,
          mathRenderer,
          axisTitleRenderer,
          style: { width: "100%", height: "100%" },
        };
        if (item.spec.type === "kice-bar") {
          return (
            <div key={item.idx} style={childStyle}>
              <KiceBarChart spec={item.spec} {...common} />
            </div>
          );
        }
        if (item.spec.type === "kice-pyramid") {
          return (
            <div key={item.idx} style={childStyle}>
              <KicePyramidChart spec={item.spec} {...common} />
            </div>
          );
        }
        if (item.spec.type === "kice-combo") {
          return (
            <div key={item.idx} style={childStyle}>
              <KiceComboChart spec={item.spec} {...common} />
            </div>
          );
        }
        if (item.spec.type === "kice-pie") {
          return (
            <div key={item.idx} style={childStyle}>
              <KicePieChart spec={item.spec} {...common} />
            </div>
          );
        }
        if (item.spec.type === "kice-line") {
          return (
            <div key={item.idx} style={childStyle}>
              <KiceLineChart spec={item.spec} {...common} />
            </div>
          );
        }
        if (item.spec.type === "kice-scatter") {
          return (
            <div key={item.idx} style={childStyle}>
              <KiceScatterChart spec={item.spec} {...common} />
            </div>
          );
        }
        if (item.spec.type === "kice-phase") {
          return (
            <div key={item.idx} style={childStyle}>
              <KicePhaseChart spec={item.spec} {...common} />
            </div>
          );
        }
        if (item.spec.type === "kice-energy-level") {
          return (
            <div key={item.idx} style={childStyle}>
              <KiceEnergyLevelChart spec={item.spec} {...common} />
            </div>
          );
        }
        if (item.spec.type === "kice-polar") {
          return (
            <div key={item.idx} style={childStyle}>
              <KicePolarChart spec={item.spec} {...common} />
            </div>
          );
        }
        if (item.spec.type === "kice-ts-diagram") {
          return (
            <div key={item.idx} style={childStyle}>
              <KiceTSDiagramChart spec={item.spec} {...common} />
            </div>
          );
        }
        if (item.spec.type === "kice-contour") {
          return (
            <div key={item.idx} style={childStyle}>
              <KiceContourChart spec={item.spec} {...common} />
            </div>
          );
        }
        const defs = new DefsRegistry(childPrefix);
        const leaf = renderLeafChart(item.spec, defs, true);
        const defsNodes = defs.toElement()?.children ?? [];
        return (
          <div key={item.idx} style={childStyle}>
            <svg
              className="kc-svg"
              xmlns="http://www.w3.org/2000/svg"
              width={leaf.width}
              height={leaf.height}
              viewBox={`0 0 ${leaf.width} ${leaf.height}`}
              style={{ width: "100%", height: "100%", display: "block" }}
            >
              {defsNodes.length > 0 ? (
                <defs>
                  <SvgAstList nodes={defsNodes} />
                </defs>
              ) : null}
              <SvgAstList nodes={[leaf.node]} />
            </svg>
          </div>
        );
      })}
    </div>
  );
}
