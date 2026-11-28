/**
 * Bridge between `kice-chart` and upstream `ztd-charts` (`kice-chart/ztd`).
 * Provides a print-ready high-contrast monochrome `ChartTheme` compatible with
 * all 47 `ztd-charts` charts (also a direct upstream PR candidate for `ztd-charts`).
 */

import type { ChartTheme } from "ztd-charts";
import { KICE_GOTHIC_FONT, KICE_MATH_FONT, KICE_SERIF_FONT } from "./core/theme";

/** High-contrast B&W exam print theme for `ztd-charts` `<ThemeProvider theme={kiceZtdTheme} />` */
export const kiceZtdTheme: ChartTheme = {
  name: "kice-print",
  bg: "#FFFFFF",
  panel: "#FFFFFF",
  ink: "#111111",
  muted: "#333333",
  dim: "#555555",
  accent: "#111111",
  accentText: "#111111",
  onAccent: "#FFFFFF",
  accent2: "#4D4D4D",
  accent3: "#7A7A7A",
  onInk: "#FFFFFF",
  line: "#555555",
  line2: "#999999",
  neutral: "#DCDCDC",
  neutralStrong: "#8C8C8C",
  onNeutralStrong: "#111111",
  neutralSoft: "#F2F2F2",
  lift: "#ECECEC",
  tint: "rgba(17, 17, 17, 0.08)",
  fontFamily: KICE_SERIF_FONT,
  monoFamily: KICE_MATH_FONT,
  radius: 0,
  radiusCode: 0,
  radiusMark: 0,
};

/** Gothic variant for `ztd-charts` print worksheets */
export const kiceZtdGothicTheme: ChartTheme = {
  ...kiceZtdTheme,
  name: "kice-gothic",
  fontFamily: KICE_GOTHIC_FONT,
};
