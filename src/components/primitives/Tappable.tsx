// Pressable with feedback on touch-down, the way native controls respond:
// the target eases in (and/or dims, for text links) the instant a finger lands
// and springs back on release, so every tap target in the app feels alive.
// Dragging off the target cancels the press (Pressable's press retention).
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { pressScale, spring } from "../../theme/motion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  // Scale while held: pressScale.button / .card / .icon, or 1 for none.
  scaleTo?: number;
  // Fade while held — iOS text-button behaviour, for links and plain labels.
  dim?: boolean;
};

export function Tappable({
  style,
  scaleTo = pressScale.button,
  dim = false,
  onPressIn,
  onPressOut,
  // Almost every Tappable is a button; text links pass "link", and the rare
  // wrapper that isn't a control passes accessible={false}.
  accessibilityRole = "button",
  ...rest
}: Props) {
  const held = useSharedValue(0);
  const animated = useAnimatedStyle(() => {
    const h = held.get();
    return dim
      ? { opacity: 1 - 0.6 * h, transform: [{ scale: 1 - (1 - scaleTo) * h }] }
      : { transform: [{ scale: 1 - (1 - scaleTo) * h }] };
  });

  return (
    <AnimatedPressable
      accessibilityRole={accessibilityRole}
      {...rest}
      onPressIn={(e) => {
        held.set(withSpring(1, spring.snappy));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        held.set(withSpring(0, spring.release));
        onPressOut?.(e);
      }}
      style={[style, animated]}
    />
  );
}
