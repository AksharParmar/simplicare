// Swipe left/right to page a calendar (next/previous day, week or month).
// The page leans after the finger with rubber-band resistance (there's no
// neighbour rendered to reveal), the decision comes from where the flick would
// land rather than where the finger let go, and on commit the new page arrives
// from the side the finger was heading, carrying its velocity. Vertical drags
// fail the pan so the screen's scroll view keeps working.
import { type ReactNode, useCallback, useEffect, useMemo, useRef } from "react";
import { useWindowDimensions } from "react-native";
import { GestureDetector, type PanGestureConfig, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  interpolate,
  Extrapolation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { project, rubberband, spring } from "../../theme/motion";
import { haptic } from "../../utils/haptics";

type Props = {
  // 1 = next (swiped left), -1 = previous (swiped right).
  onPage: (dir: 1 | -1) => void;
  children: ReactNode;
};

// Commit when the projected landing point passes this fraction of the width.
const COMMIT_FRACTION = 0.25;

export function SwipePager({ onPage, children }: Props) {
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);

  // Through a ref so a new `onPage` each render doesn't rebuild the gesture
  // (usePanGesture re-sends its whole config when it changes).
  const onPageRef = useRef(onPage);
  useEffect(() => {
    onPageRef.current = onPage;
  }, [onPage]);
  const page = useCallback((dir: 1 | -1) => {
    haptic.selection();
    onPageRef.current(dir);
  }, []);

  const config = useMemo<PanGestureConfig>(
    () => ({
      activeOffsetX: [-14, 14],
      failOffsetY: [-12, 12],
      onActivate: () => {
        "worklet";
        cancelAnimation(x);
      },
      onUpdate: (e) => {
        "worklet";
        x.set(rubberband(e.translationX, width));
      },
      onDeactivate: (e) => {
        "worklet";
        const landing = e.translationX + project(e.velocityX);
        if (Math.abs(landing) > width * COMMIT_FRACTION) {
          const dir = landing < 0 ? 1 : -1;
          scheduleOnRN(page, dir);
          // The next page enters from the side the finger was moving toward,
          // continuing in the same direction (no reversal at the seam).
          x.set(-x.get());
          x.set(withSpring(0, { ...spring.fling, velocity: e.velocityX }));
          return;
        }
        x.set(withSpring(0, { ...spring.fling, velocity: e.velocityX }));
      },
    }),
    [page, width, x]
  );
  const pan = usePanGesture(config);

  const style = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(x.get()), [0, width * 0.5], [1, 0.6], Extrapolation.CLAMP),
    transform: [{ translateX: x.get() }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={style}>{children}</Animated.View>
    </GestureDetector>
  );
}
