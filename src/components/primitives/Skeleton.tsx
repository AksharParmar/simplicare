// Placeholder block for cold loads: a pale shape that gently breathes, so a
// screen keeps its layout while data arrives instead of collapsing to a spinner.
import { useEffect } from "react";
import type { DimensionValue, ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

type Props = {
  width?: DimensionValue;
  height: DimensionValue;
  radius?: number;
  style?: ViewStyle;
};

export function Skeleton({ width = "100%", height, radius = 12, style }: Props) {
  const pulse = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    // Holds still with Reduce Motion on.
    if (reduceMotion) return;
    pulse.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(pulse);
  }, [pulse, reduceMotion]);
  const anim = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * pulse.get() }));
  return (
    // Decorative: the screen around it announces "Loading" once.
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: radius, backgroundColor: "rgba(4,52,44,0.07)" }, style, anim]}
    />
  );
}
