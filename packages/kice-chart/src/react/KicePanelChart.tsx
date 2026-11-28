import { useId, useMemo, type ReactNode } from "react";
import { renderLeafChart } from "../charts/panel";
import { buildKiceChromeNodes, measureChrome } from "../core/frame";
import { DefsRegistry } from "../core/svg";
import { resolveKiceTheme } from "../core/theme";
import type { KiceLeafSpec, KicePanelSpec } from "../spec/types";
import { KiceBarChart } from "./KiceBarChart";
import { KiceComboChart } from "./KiceComboChart";
import { KiceContourChart } from "./KiceContourChart";
import {
  KiceAreaChart,
  KiceElevationZoneChart,
  KiceEnergyBandChart,
  KicePolarityStripChart,
  KiceTreemapChart,
} from "./KiceDiagramCharts";
import { KiceEnergyLevelChart } from "./KiceEnergyLevelChart";
import { KiceLineChart } from "./KiceLineChart";
import { KicePhaseChart } from "./KicePhaseChart";
import { KicePieChart } from "./KicePieChart";
import { KicePolarChart } from "./KicePolarChart";
import { KicePyramidChart } from "./KicePyramidChart";
import { KiceScatterChart } from "./KiceScatterChart";
import {
  KiceNumberLineChart,
  KiceReactionPathChart,
  KiceSpectrumChart,
  KiceTernaryChart,
  KiceWindBarbChart,
} from "./KiceScientificCharts";
import { KiceTSDiagramChart } from "./KiceTSDiagramChart";
import { SvgAstList } from "./svgAst";
import type { KiceBaseReactProps } from "./types";

export interface KicePanelChartProps extends KiceBaseReactProps {
  spec: KicePanelSpec;
}

export function hasInteractivePanelChild(spec: KicePanelSpec): boolean {
  return spec.panels.some((child) => child.type !== "kice-table");
}

function renderInteractiveLeaf(spec: KiceLeafSpec, common: KiceBaseReactProps): ReactNode | null {
  switch (spec.type) {
    case "kice-bar":
      return <KiceBarChart spec={spec} {...common} />;
    case "kice-pyramid":
      return <KicePyramidChart spec={spec} {...common} />;
    case "kice-combo":
      return <KiceComboChart spec={spec} {...common} />;
    case "kice-pie":
      return <KicePieChart spec={spec} {...common} />;
    case "kice-line":
      return <KiceLineChart spec={spec} {...common} />;
    case "kice-scatter":
      return <KiceScatterChart spec={spec} {...common} />;
    case "kice-phase":
      return <KicePhaseChart spec={spec} {...common} />;
    case "kice-energy-level":
      return <KiceEnergyLevelChart spec={spec} {...common} />;
    case "kice-polar":
      return <KicePolarChart spec={spec} {...common} />;
    case "kice-ts-diagram":
      return <KiceTSDiagramChart spec={spec} {...common} />;
    case "kice-contour":
      return <KiceContourChart spec={spec} {...common} />;
    case "kice-wind-barb":
      return <KiceWindBarbChart spec={spec} {...common} />;
    case "kice-spectrum":
      return <KiceSpectrumChart spec={spec} {...common} />;
    case "kice-number-line":
      return <KiceNumberLineChart spec={spec} {...common} />;
    case "kice-ternary":
      return <KiceTernaryChart spec={spec} {...common} />;
    case "kice-reaction-path":
      return <KiceReactionPathChart spec={spec} {...common} />;
    case "kice-energy-band":
      return <KiceEnergyBandChart spec={spec} {...common} />;
    case "kice-area":
      return <KiceAreaChart spec={spec} {...common} />;
    case "kice-polarity-strip":
      return <KicePolarityStripChart spec={spec} {...common} />;
    case "kice-treemap":
      return <KiceTreemapChart spec={spec} {...common} />;
    case "kice-elevation-zone":
      return <KiceElevationZoneChart spec={spec} {...common} />;
    case "kice-table":
      return null;
  }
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
        const common: KiceBaseReactProps = {
          ...rest,
          idPrefix: childPrefix,
          mathRenderer,
          axisTitleRenderer,
          style: { width: "100%", height: "100%" },
        };
        const interactiveChild = renderInteractiveLeaf(item.spec, common);
        if (interactiveChild) {
          return (
            <div key={item.idx} style={childStyle}>
              {interactiveChild}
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
