/**
 * Pure TypeScript zero-dependency SVG AST and serializer.
 * Produces deterministic, print-ready standalone SVG without DOM or React.
 */

export type SvgAttrValue = string | number | boolean | undefined | null;

export interface SvgElement {
  tag: string;
  attrs: Record<string, SvgAttrValue>;
  children: SvgChild[];
}

export interface SvgRaw {
  readonly raw: string;
}

export type SvgChild = SvgElement | SvgRaw | string | null | undefined | false;

/** Embed pre-rendered SVG/XML markup (e.g. MathJax SVG or KaTeX foreignObject). */
export function rawSvg(raw: string): SvgRaw {
  return { raw };
}

/** Narrow an `SvgChild` to an `SvgElement` (excludes strings, `SvgRaw`, and falsy values). */
export function isSvgElement(child: SvgChild): child is SvgElement {
  return typeof child === "object" && child !== null && "tag" in child;
}

/** Round coordinates cleanly to 2 decimal places so SVG stays compact and deterministic */
export function n(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.round(v * 100) / 100;
}

/** Snap a 1px horizontal/vertical stroke to the nearest half-pixel (idempotent) for crisp print & raster edges */
export function crisp(v: number): number {
  return Math.floor(v) + 0.5;
}

export function escXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

export function el(tag: string, attrs: Record<string, SvgAttrValue> = {}, ...children: (SvgChild | SvgChild[])[]): SvgElement {
  const flat: SvgChild[] = [];
  for (const ch of children) {
    if (Array.isArray(ch)) {
      for (const item of ch) {
        if (item !== null && item !== undefined && item !== false) flat.push(item);
      }
    } else if (ch !== null && ch !== undefined && ch !== false) {
      flat.push(ch);
    }
  }
  return { tag, attrs, children: flat };
}

export function serializeSvg(node: SvgElement): string {
  const parts: string[] = [`<${node.tag}`];
  for (const [key, val] of Object.entries(node.attrs)) {
    if (val === undefined || val === null || val === false) continue;
    const str = val === true ? key : typeof val === "number" ? String(n(val)) : String(val);
    parts.push(` ${key}="${escXml(str)}"`);
  }
  if (node.children.length === 0) {
    parts.push("/>");
    return parts.join("");
  }
  parts.push(">");
  for (const ch of node.children) {
    if (typeof ch === "string") {
      parts.push(escXml(ch));
    } else if (ch && "raw" in ch) {
      parts.push(ch.raw);
    } else if (ch) {
      parts.push(serializeSvg(ch));
    }
  }
  parts.push(`</${node.tag}>`);
  return parts.join("");
}

/**
 * Per-render `<defs>` registry so pattern, clipPath, and arrow marker IDs
 * stay deterministic and deduplicated within one SVG document.
 */
export class DefsRegistry {
  private readonly items = new Map<string, SvgElement>();
  readonly prefix: string;

  constructor(prefix = "kc") {
    this.prefix = prefix;
  }

  id(key: string): string {
    return `${this.prefix}-${key}`;
  }

  add(key: string, node: SvgElement): string {
    const id = this.id(key);
    if (!this.items.has(id)) {
      this.items.set(id, { ...node, attrs: { id, ...node.attrs } });
    }
    return id;
  }

  toElement(): SvgElement | null {
    if (this.items.size === 0) return null;
    return el("defs", {}, [...this.items.values()]);
  }
}
