import { useEffect, useId, useMemo, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { lineDashArray, renderMarker } from "../core/patterns";
import type { SvgElement } from "../core/svg";
import type { KiceTheme } from "../core/theme";
import { ensureKiceStyles } from "./css";
import { useIsoLayoutEffect } from "./hooks";
import { KiceRichText } from "./KiceRichText";
import { renderSvgChild, SvgAstList } from "./svgAst";
import type { KiceChartEvent, KiceTooltipData, KiceTooltipRow } from "./types";
import type { KiceChartCtx } from "./useKiceChart";

export interface KiceChartFrameProps {
  c: KiceChartCtx;
  width: number;
  height: number;
  theme: KiceTheme;
  kind: string;
  ariaLabel?: string;
  description: string;
  events: KiceChartEvent[];
  tip: KiceTooltipData | null;
  renderTip?: boolean | ((event: KiceChartEvent) => ReactNode);
  announce?: string;
  defs?: readonly SvgElement[];
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

const MAX_TABLE_ROWS = 60;
const MAX_TIP_ROWS = 10;

export const SR_ONLY: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
};

function TooltipSwatch({ row, theme }: { row: KiceTooltipRow; theme: KiceTheme }) {
  if (row.lineStyle || row.marker) {
    const mk = row.marker && row.marker !== "none" ? renderMarker(row.marker, 7, 5, 2.5, theme) : null;
    return (
      <svg width={14} height={10} viewBox="0 0 14 10" aria-hidden="true" style={{ width: 14, height: 10, flexShrink: 0 }}>
        {row.lineStyle ? (
          <line
            x1={0}
            y1={5}
            x2={14}
            y2={5}
            stroke={theme.ink}
            strokeWidth={1.5}
            strokeDasharray={lineDashArray(row.lineStyle)}
          />
        ) : null}
        {mk ? renderSvgChild(mk, "mk") : null}
      </svg>
    );
  }
  if (!row.fill) return null;
  return (
    <svg width={10} height={10} viewBox="0 0 10 10" aria-hidden="true" style={{ width: 10, height: 10, flexShrink: 0 }}>
      <rect x={0.5} y={0.5} width={9} height={9} fill={row.fill} stroke={theme.ink} strokeWidth={0.8} />
    </svg>
  );
}

export function KiceChartFrame(props: KiceChartFrameProps) {
  const { c, width, height, theme, events } = props;
  const uid = useId().replace(/:/g, "");
  const titleId = `${uid}t`;
  const descId = `${uid}d`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  c.events.current = events;

  useIsoLayoutEffect(() => {
    ensureKiceStyles();
  }, []);

  const count = events.length;
  const nav = count > 0;
  const label = props.ariaLabel ?? props.kind;

  const tableSig = useMemo(
    () =>
      nav
        ? `${events.length}\u0002${events
            .slice(0, MAX_TABLE_ROWS)
            .map((e) => `${e.label}\u0001${e.series ?? ""}\u0001${e.formatted}`)
            .join("\u0002")}`
        : "",
    [events, nav],
  );

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const table = useMemo(() => <DataTable label={label} events={events} />, [label, tableSig]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const cur = c.active;
    let next: number | null | undefined;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = cur === null ? 0 : (cur + 1) % count;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = cur === null ? count - 1 : (cur - 1 + count) % count;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = count - 1;
        break;
      case "Escape":
        if (cur === null) return;
        next = null;
        break;
      case "Enter":
      case " ":
        if (cur !== null) {
          e.preventDefault();
          c.click(cur);
        }
        return;
      default:
        return;
    }
    e.preventDefault();
    c.setActive(next, "keyboard");
  };

  // Keep touch-selected tooltip open until user taps outside the chart
  const { via, node, setActive } = c;
  useEffect(() => {
    if (via !== "touch" || !node) return undefined;
    const off = (ev: Event) => {
      if (!node.contains(ev.target as Node)) setActive(null);
    };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [via, node, setActive]);

  const activeEvent = c.active !== null ? events[c.active] ?? null : null;
  const tip = c.showTooltip && props.renderTip !== false ? props.tip : null;
  // Use untransformed local CSS layout width (clientWidth) so tooltips stay pixel-accurate
  // both in responsive containers AND inside CSS-scaled pan/zoom canvases.
  const localW = tip ? c.node?.clientWidth || svgRef.current?.clientWidth || 0 : 0;
  const scale = tip && localW > 0 && width > 0 ? localW / width : 1;
  const customTip = typeof props.renderTip === "function" && activeEvent ? props.renderTip(activeEvent) : null;

  const live =
    props.announce ??
    (c.via === "keyboard" && activeEvent
      ? `${activeEvent.label}${activeEvent.series ? ` ${activeEvent.series}` : ""}: ${activeEvent.formatted} (${(c.active ?? 0) + 1}/${count})`
      : "");

  let tipStyle: CSSProperties | undefined;
  if (tip) {
    const px = tip.x * scale;
    const py = tip.y * scale;
    const boxW = width * scale;
    const shiftX = `clamp(${(4 - px).toFixed(1)}px, -50%, calc(${(boxW - px - 4).toFixed(1)}px - 100%))`;
    const below = py < 64;
    tipStyle = {
      position: "absolute",
      left: px,
      top: py,
      transform: `translate(${shiftX}, ${below ? "14px" : "calc(-100% - 12px)"})`,
      background: theme.paper,
      color: theme.ink,
      border: `1px solid ${theme.ink}`,
      borderRadius: 4,
      padding: "7px 10px",
      pointerEvents: "none",
      whiteSpace: "nowrap",
      fontSize: 13,
      lineHeight: "19px",
      fontFamily: theme.hangulSerifFont,
      zIndex: 5,
      boxShadow: "0 8px 22px -6px rgba(0, 0, 0, 0.22), 0 2px 5px rgba(0, 0, 0, 0.08)",
      fontVariantNumeric: "tabular-nums",
      minWidth: 104,
      maxWidth: Math.max(160, boxW - 8),
    };
  }

  const onPointerLeave = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    c.setHoveredSeries(null);
    if (c.via !== "keyboard") c.setActive(null);
  };

  const shownRows = tip && tip.rows.length > MAX_TIP_ROWS ? [...tip.rows.slice(0, MAX_TIP_ROWS), { label: `외 ${tip.rows.length - MAX_TIP_ROWS}개`, value: "" }] : tip?.rows ?? [];

  return (
    <div
      ref={c.ref}
      className={`kc-root${c.reduced ? " kc-still" : ""}${props.className ? ` ${props.className}` : ""}`}
      role="group"
      aria-roledescription="차트"
      aria-label={label}
      aria-describedby={descId}
      tabIndex={nav ? 0 : undefined}
      onKeyDown={nav ? onKeyDown : undefined}
      onBlur={(e) => {
        if (c.via === "keyboard" && !e.currentTarget.contains(e.relatedTarget as Node)) {
          c.setActive(null);
        }
      }}
      onPointerLeave={onPointerLeave}
      style={props.style}
    >
      <svg
        ref={svgRef}
        className="kc-svg"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-labelledby={`${titleId} ${descId}`}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ maxWidth: "100%", height: "auto", touchAction: "pan-y" }}
      >
        <title id={titleId}>{label}</title>
        <desc id={descId}>{props.description}</desc>
        {props.defs && props.defs.length > 0 ? (
          <defs>
            <SvgAstList nodes={props.defs} />
          </defs>
        ) : null}
        {props.children}
      </svg>
      {tip ? (
        <div className="kc-tip" aria-hidden="true" style={tipStyle}>
          {customTip ?? (
            <>
              {tip.subtitle ? (
                <div style={{ fontSize: 11.5, color: theme.inkMuted, lineHeight: "15px", marginBottom: 1 }}>
                  <KiceRichText text={tip.subtitle} theme={theme} fontSize={11.5} voice={tip.subtitleVoice} />
                </div>
              ) : null}
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 13,
                  color: theme.ink,
                  marginBottom: shownRows.length ? 4 : 0,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                <KiceRichText text={tip.title} theme={theme} fontSize={13} voice={tip.titleVoice} />
              </div>
              {shownRows.map((row, idx) => (
                <div key={idx} style={{ display: "flex", alignItems: "center", gap: 14, justifyContent: "space-between" }}>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      color: row.strong === false ? theme.inkMuted : theme.ink,
                      fontWeight: row.strong ? 700 : 400,
                    }}
                  >
                    <TooltipSwatch row={row} theme={theme} />
                    {row.label ? (
                      <span>
                        <KiceRichText text={row.label} theme={theme} fontSize={13} voice={row.labelVoice ?? "gothic"} />
                      </span>
                    ) : null}
                  </span>
                  <span style={{ fontWeight: row.strong === false ? 400 : 700, color: theme.ink }}>
                    {typeof row.value === "string" ? (
                      <KiceRichText text={row.value} theme={theme} fontSize={13} voice={row.valueVoice} />
                    ) : (
                      row.value
                    )}
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      ) : null}
      <span className="kc-sr" style={SR_ONLY} aria-live="polite" aria-atomic="true">
        {live}
      </span>
      {nav ? table : null}
    </div>
  );
}

function DataTable({ label, events }: { label: string; events: KiceChartEvent[] }) {
  return (
    <div className="kc-sr" style={SR_ONLY}>
      <table>
        <caption>{label} 데이터</caption>
        <tbody>
          {events.slice(0, MAX_TABLE_ROWS).map((e, i) => (
            <tr key={i}>
              <th scope="row">{e.series ? `${e.label} · ${e.series}` : e.label}</th>
              <td>{e.formatted}</td>
            </tr>
          ))}
          {events.length > MAX_TABLE_ROWS ? (
            <tr>
              <td colSpan={2}>외 {events.length - MAX_TABLE_ROWS}개 항목</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
