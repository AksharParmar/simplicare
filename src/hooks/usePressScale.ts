// Spring-driven press feedback: the view eases down while held and springs back
// on release, instead of snapping between two styles in a single frame.
import { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { spring } from "../theme/motion";

export function usePressScale(to = 0.97) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const onPressIn = () => {
    scale.value = withSpring(to, spring.snappy);
  };
  const onPressOut = () => {
    scale.value = withSpring(1, spring.release);
  };
  return { style, onPressIn, onPressOut };
}
