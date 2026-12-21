import { BlurView } from "expo-blur";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View, type ViewStyle } from "react-native";
import { useReduceTransparency } from "../../hooks/useReduceTransparency";
import { color, radius, shadow } from "../../theme/tokens";

type Variant = "glass" | "glassLight";

type Props = {
  children?: ReactNode;
  variant?: Variant;
  intensity?: number;
  style?: ViewStyle | ViewStyle[];
  outerStyle?: ViewStyle | ViewStyle[];
  borderRadius?: number;
  noShadow?: boolean;
};

// Outer wrapper carries shadow + margin/positioning so the card can place itself
// in its parent. Inner wrapper holds borderRadius+overflow (for clipping) and
// every layout prop (padding, flex, dimensions, etc.) so children align inside.
const OUTER_KEYS = new Set([
  "margin",
  "marginTop",
  "marginBottom",
  "marginLeft",
  "marginRight",
  "marginVertical",
  "marginHorizontal",
  "marginStart",
  "marginEnd",
  "position",
  "top",
  "left",
  "right",
  "bottom",
  "zIndex",
  "transform",
  "opacity",
  "flex",
  "flexGrow",
  "flexShrink",
  "flexBasis",
  "alignSelf",
]);

function partition(style?: ViewStyle | ViewStyle[]): [ViewStyle, ViewStyle] {
  const flat = StyleSheet.flatten(style) as ViewStyle | undefined;
  if (!flat) return [{}, {}];
  const outer: ViewStyle = {};
  const inner: ViewStyle = {};
  for (const [k, v] of Object.entries(flat) as [keyof ViewStyle, unknown][]) {
    if (OUTER_KEYS.has(k as string)) (outer as Record<string, unknown>)[k as string] = v;
    else (inner as Record<string, unknown>)[k as string] = v;
  }
  return [outer, inner];
}

export function GlassCard({
  children,
  variant = "glassLight",
  intensity,
  style,
  outerStyle,
  borderRadius = radius.card,
  noShadow = false,
}: Props) {
  const isDark = variant === "glass";
  const blurIntensity = intensity ?? (isDark ? 60 : 28);
  // expo-blur's BlurView is unreliable on Android: it ignores the parent's
  // rounded-corner clipping and renders as a flat white/dark SQUARE inside the
  // card (the artifact seen on the This Week, calendar, and Sync cards). So on
  // Android we skip the real blur and use a more opaque solid fill — it reads as
  // a clean frosted surface and clips to the rounded corners correctly.
  const isAndroid = Platform.OS === "android";
  // Reduce Transparency: no blur, near-solid fill (same as the Android path).
  const reduceTransparency = useReduceTransparency();
  const solid = isAndroid || reduceTransparency;
  const fill = isDark
    ? solid
      ? "rgba(6,34,28,0.94)"
      : "rgba(3,32,26,0.55)"
    : solid
      ? "rgba(255,255,255,0.95)"
      : "rgba(255,255,255,0.66)";
  const border = isDark ? "rgba(255,255,255,0.28)" : color.whiteAlpha.a80;
  const shadowStyle = noShadow ? null : isDark ? shadow.glass : shadow.glassLight;

  const [outerFromStyle, innerFromStyle] = partition(style);

  return (
    <View
      style={[
        { borderRadius },
        shadowStyle,
        // On Android an elevated view with no solid background casts a SQUARE
        // shadow; backing the outer view with the (opaque) fill makes the
        // elevation follow the rounded shape.
        isAndroid && { backgroundColor: fill },
        outerFromStyle,
        outerStyle,
      ]}
    >
      <View style={[{ borderRadius, overflow: "hidden" }, innerFromStyle]}>
        {!solid && (
          <BlurView
            intensity={blurIntensity}
            tint={isDark ? "dark" : "light"}
            style={StyleSheet.absoluteFill}
          />
        )}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: fill, borderRadius, borderWidth: 1, borderColor: border },
          ]}
        />
        {children}
      </View>
    </View>
  );
}
