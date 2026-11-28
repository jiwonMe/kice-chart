import { Fragment, type CSSProperties, type ReactNode } from "react";
import { extractTex, texToKiceInline } from "../core/math";
import { isSvgElement, type SvgChild } from "../core/svg";
import { renderRichTextChildren } from "../core/text";
import type { KiceFontVoice, KiceTheme } from "../core/theme";

export interface KiceRichTextProps {
  text: string;
  theme: KiceTheme;
  fontSize?: number;
  voice?: KiceFontVoice;
}

function normalizeTexForInline(text: string): string {
  const extracted = extractTex(text);
  if (extracted) return texToKiceInline(extracted.tex);
  if (!text.includes("$")) return text;
  return text.replace(/\$\$([^$]+)\$\$|\$([^$]+)\$/g, (_, d: string | undefined, i: string | undefined) => texToKiceInline((d ?? i ?? "").trim()));
}

function tspanToHtml(child: SvgChild, key: number): ReactNode {
  if (child === null || child === undefined || child === false) return null;
  if (typeof child === "string") return child;
  if (!isSvgElement(child)) return null;

  // Skip the SVG-only zero-width baseline reset tspan emitted after sub/sup runs
  if (child.children.length === 1 && child.children[0] === "\u200B") return null;

  const style: CSSProperties = {};
  const attrs = child.attrs;

  if (typeof attrs["font-family"] === "string") style.fontFamily = attrs["font-family"];
  if (typeof attrs["font-style"] === "string") style.fontStyle = attrs["font-style"];
  if (typeof attrs["font-size"] === "number") style.fontSize = attrs["font-size"];
  if (typeof attrs["letter-spacing"] === "string") style.letterSpacing = attrs["letter-spacing"];

  const dy = typeof attrs.dy === "number" ? attrs.dy : 0;
  if (dy > 0) {
    style.verticalAlign = "-0.24em";
    style.lineHeight = 0;
  } else if (dy < 0) {
    style.verticalAlign = "0.34em";
    style.lineHeight = 0;
  } else if (typeof attrs["baseline-shift"] === "string") {
    style.verticalAlign = attrs["baseline-shift"];
  }

  const content = child.children.map((c, idx) => tspanToHtml(c, idx));
  return (
    <span key={key} style={style}>
      {content}
    </span>
  );
}

/**
 * Renders text in HTML using the exact same script-routing, font-voice,
 * letter-spacing, optical baseline-shift, and inline math rules as SVG `richText`.
 */
export function KiceRichText({ text, theme, fontSize = 13, voice }: KiceRichTextProps) {
  const resolved = normalizeTexForInline(text);
  const runs = renderRichTextChildren(resolved, theme, fontSize, voice);
  return <Fragment>{runs.map((child, idx) => tspanToHtml(child, idx))}</Fragment>;
}
