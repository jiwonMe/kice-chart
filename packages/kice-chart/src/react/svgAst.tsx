import { createElement, Fragment, type ReactNode } from "react";
import { n, type SvgAttrValue, type SvgChild, type SvgElement } from "../core/svg";

const ATTR_MAP: Record<string, string> = {
  class: "className",
  "stroke-width": "strokeWidth",
  "stroke-dasharray": "strokeDasharray",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-linecap": "strokeLinecap",
  "stroke-opacity": "strokeOpacity",
  "fill-opacity": "fillOpacity",
  "fill-rule": "fillRule",
  "clip-path": "clipPath",
  "clip-rule": "clipRule",
  "marker-end": "markerEnd",
  "marker-start": "markerStart",
  "marker-mid": "markerMid",
  "stop-color": "stopColor",
  "stop-opacity": "stopOpacity",
  "text-anchor": "textAnchor",
  "dominant-baseline": "dominantBaseline",
  "baseline-shift": "baselineShift",
  "font-family": "fontFamily",
  "font-size": "fontSize",
  "font-style": "fontStyle",
  "font-weight": "fontWeight",
  "letter-spacing": "letterSpacing",
  "paint-order": "paintOrder",
  "shape-rendering": "shapeRendering",
  "vector-effect": "vectorEffect",
  "pointer-events": "pointerEvents",
};

function mapAttrKey(key: string): string {
  if (key in ATTR_MAP) return ATTR_MAP[key];
  if (key.startsWith("aria-") || key.startsWith("data-")) return key;
  if (key.includes("-")) {
    return key.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
  }
  return key;
}

function mapAttrs(attrs: Record<string, SvgAttrValue>, key?: string | number): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (key !== undefined) out.key = key;
  for (const [rawKey, val] of Object.entries(attrs)) {
    if (val === undefined || val === null || val === false) continue;
    if (rawKey === "xmlns") continue;
    const mapped = mapAttrKey(rawKey);
    out[mapped] = typeof val === "number" ? n(val) : val;
  }
  return out;
}

/** Converts a kice-chart pure SvgChild AST into React SVG elements. */
export function renderSvgChild(child: SvgChild, key: string | number): ReactNode {
  if (child === null || child === undefined || child === false) return null;
  if (typeof child === "string") return child;
  if ("raw" in child) {
    return <g key={key} dangerouslySetInnerHTML={{ __html: child.raw }} />;
  }
  const elNode: SvgElement = child;
  const props = mapAttrs(elNode.attrs, key);
  if (elNode.children.length === 0) {
    return createElement(elNode.tag, props);
  }
  const kids = elNode.children.map((c, idx) => renderSvgChild(c, idx));
  return createElement(elNode.tag, props, ...kids);
}

/** Renders an array of kice-chart SvgChild AST nodes as React SVG elements. */
export function SvgAstList({ nodes }: { nodes: readonly SvgChild[] }) {
  return <Fragment>{nodes.map((node, i) => renderSvgChild(node, i))}</Fragment>;
}
