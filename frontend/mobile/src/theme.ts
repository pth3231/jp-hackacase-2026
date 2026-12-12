import { Easing, Platform, type TextStyle } from "react-native";

import { nativeColor, tokens } from "../../shared/tokens";

export const px = (rem: string) => parseFloat(rem) * 16;

export const color = nativeColor;

/** Same 4-pt rhythm as the web's Tailwind spacing (space-y-1 = 4, -2 = 8, -3 = 12, -4 = 16 ...). */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** The web's layout tokens (--spacing-*), in px. */
export const size = {
  tap: px(tokens.spacing.tap),
  topbar: px(tokens.spacing.topbar),
  tabbar: px(tokens.spacing.tabbar),
  row: px(tokens.spacing.row),
  inset: px(tokens.spacing.inset),
  nudge: px(tokens.spacing.nudge),
} as const;
export const radius = {
  sm: px(tokens.radius.sm),
  md: px(tokens.radius.md),
  lg: px(tokens.radius.lg),
  xl: px(tokens.radius.xl),
  pill: 9999,
} as const;

/**
 * The web's --font-sans stack. In a browser it is used verbatim. On a phone the same stack
 * resolves to the platform UI face (SF on iOS, Roboto on Android), which is what leaving
 * fontFamily unset gives, so native needs no override.
 */
const fontFamily = Platform.OS === "web" ? { fontFamily: tokens.font.sans } : {};

const t = (name: "title" | "heading" | "row" | "body" | "meta" | "caption"): TextStyle => ({
  ...fontFamily,
  fontSize: px(tokens.text[name]),
  lineHeight: px(tokens.text[`${name}--line-height`]),
});

/** The web's text scale (text-title ... text-caption): size + line height, from the shared tokens. */
export const type = {
  title: t("title"),
  heading: t("heading"),
  row: t("row"),
  body: t("body"),
  meta: t("meta"),
  caption: t("caption"),
} as const;
export const weight = { regular: "400", semibold: "600", bold: "700" } as const;
/** `tabular-nums` on the web: digits keep their width so times and distances line up. */
export const tabular: Pick<TextStyle, "fontVariant"> = { fontVariant: ["tabular-nums"] };

/** Exponential ease-out: quick start, long soft landing (the web's --ease-out). */
export const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
export const duration = { press: 120, field: 180, fade: 240, sheet: 320 } as const;

/** --shadow-card and --shadow-float, as React Native shadows. */
export const shadow = {
  card: {
    shadowColor: color.fg,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 2,
  },
  float: {
    shadowColor: color.fg,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 6,
  },
  sheet: {
    shadowColor: color.fg,
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 8,
  },
} as const;
