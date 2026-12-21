export const color = {
  forest: "#04342C",
  forest2: "#0A4A3E",
  // Brand teal: icons, checks, focus rings, decoration. Too light for text or
  // for a fill with white text on it (3.4:1); use `accent` there.
  teal: "#1D9E75",
  teal2: "#0F7251",
  // Teal that carries text: primary button fill, links, teal labels on light
  // surfaces. White on it is 5.4:1, it on white 5.4:1, on pale 4.8:1.
  accent: "#13785A",
  onAccent: "#FFFFFF",
  sage: "#5DCAA5",
  pale: "#E1F5EE",

  // Three text roles. `gray` is the muted one (captions, meta, placeholders'
  // neighbours) and still clears 4.5:1 on white, screen and pale.
  ink: "#1C1C1E",
  textSecondary: "#4A4944",
  gray: "#67665F",
  placeholder: "#8A8982",
  screen: "#F5F5F5",
  surface: "#FFFFFF",
  danger: "#C0492F",

  // Supplements: a warm honey tone so they read apart from teal medications.
  honey: "#9A6B12",
  honeyPale: "#FBF1D6",

  hairline: "rgba(0,0,0,0.07)",
  inputBorder: "#D3D1C7",

  whiteAlpha: {
    a05: "rgba(255,255,255,0.05)",
    a10: "rgba(255,255,255,0.10)",
    a14: "rgba(255,255,255,0.14)",
    a16: "rgba(255,255,255,0.16)",
    a22: "rgba(255,255,255,0.22)",
    a25: "rgba(255,255,255,0.25)",
    a30: "rgba(255,255,255,0.30)",
    a34: "rgba(255,255,255,0.34)",
    a60: "rgba(255,255,255,0.60)",
    a66: "rgba(255,255,255,0.66)",
    a70: "rgba(255,255,255,0.70)",
    a72: "rgba(255,255,255,0.72)",
    a80: "rgba(255,255,255,0.80)",
  },

  tealFocusRing: "rgba(29,158,117,0.14)",
  forestScrim: "rgba(4,52,44,0.35)",
} as const;

// Nested corners: an inner radius is the outer one minus the padding between
// them. Controls (inputs, buttons, chips) share `sm`; cards `card`.
export const radius = {
  xs: 6,
  input: 14,
  sm: 14,
  icon: 16,
  card: 22,
  pill: 999,
} as const;

// 4pt grid. Space inside a group stays smaller than space between groups.
export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  smd: 12,
  md: 16,
  mdl: 20,
  lg: 24,
  xl: 32,
  xxl: 40,
} as const;

export const font = {
  serif: "InstrumentSerif_400Regular",
  serifItalic: "InstrumentSerif_400Regular_Italic",
  light: "Inter_300Light",
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
} as const;

// Size-specific tracking, Apple-style: display sizes tighten as they grow
// (letters read too far apart otherwise), body stays at 0, tiny text opens up
// slightly for legibility. Never one letterSpacing for every size.
export function track(size: number): number {
  const em = size >= 34 ? -0.015 : size >= 24 ? -0.01 : size >= 20 ? -0.005 : size <= 12 ? 0.01 : 0;
  return Math.round(size * em * 100) / 100;
}

type TypeStyle = {
  fontFamily: string;
  fontSize: number;
  lineHeight?: number;
  letterSpacing?: number;
  color?: string;
};

export const type: Record<
  "hero" | "greet" | "h2" | "serif20" | "body" | "label" | "cap" | "section" | "button",
  TypeStyle
> = {
  hero: { fontFamily: font.serif, fontSize: 38, lineHeight: 40, letterSpacing: track(38) },
  greet: { fontFamily: font.serif, fontSize: 30, lineHeight: 33, letterSpacing: track(30) },
  h2: { fontFamily: font.serif, fontSize: 26, lineHeight: 29, letterSpacing: track(26) },
  serif20: { fontFamily: font.serif, fontSize: 20, lineHeight: 24, letterSpacing: track(20) },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: font.regular, fontSize: 13, color: color.gray },
  cap: { fontFamily: font.regular, fontSize: 12, letterSpacing: track(12), color: color.gray },
  // Section headings are sentence case at body-adjacent size: no tracked
  // uppercase eyebrows.
  section: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.gray,
  },
  button: { fontFamily: font.medium, fontSize: 16 },
};

// Shadows are neutral (never tinted with the brand) and soft: depth, not glow.
export const shadow = {
  glass: {
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  glassLight: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  card: {
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  fab: {
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
} as const;
