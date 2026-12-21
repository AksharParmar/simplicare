// Swipe to page a calendar: left/right by default (next/previous day, week or
// month), or up/down with `axis="y"`. The page leans after the finger with
// rubber-band resistance (there's no neighbour rendered to reveal), the
// decision comes from where the flick would land rather than where the finger
// let go, and on commit the new page arrives from the side the finger was
// heading, carrying its velocity. Drags along the other axis fail the pan, so
// a horizontal pager leaves the screen's scroll view alone. A vertical pager
// competes with it, so pass the scroll view's gesture as `block` to make the
// scroll wait while the finger is on the pager.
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
  // 1 = next (swiped left or up), -1 = previous (swiped right or down).
  onPage: (dir: 1 | -1) => void;
  axis?: "x" | "y";
  block?: PanGestureConfig["block"];
  children: ReactNode;
};

// Commit when the projected landing point passes this fraction of the width.
const COMMIT_FRACTION = 0.25;

export function SwipePager({ onPage, axis = "x", block, children }: Props) {
  const { width } = useWindowDimensions();
  // Offset along the paging axis. Width is the reference size on both axes, so
  // a vertical flick commits at the same distance as a horizontal one.
  const x = useSharedValue(0);
  const vertical = axis === "y";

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
      ...(vertical
        ? { activeOffsetY: [-14, 14], failOffsetX: [-12, 12] }
        : { activeOffsetX: [-14, 14], failOffsetY: [-12, 12] }),
      ...(block ? { block } : {}),
      onActivate: () => {
        "worklet";
        cancelAnimation(x);
      },
      onUpdate: (e) => {
        "worklet";
        x.set(rubberband(vertical ? e.translationY : e.translationX, width));
      },
      onDeactivate: (e) => {
        "worklet";
        const velocity = vertical ? e.velocityY : e.velocityX;
        const landing = (vertical ? e.translationY : e.translationX) + project(velocity);
        if (Math.abs(landing) > width * COMMIT_FRACTION) {
          const dir = landing < 0 ? 1 : -1;
          scheduleOnRN(page, dir);
          // The next page enters from the side the finger was moving toward,
          // continuing in the same direction (no reversal at the seam).
          x.set(-x.get());
          x.set(withSpring(0, { ...spring.fling, velocity }));
          return;
        }
        x.set(withSpring(0, { ...spring.fling, velocity }));
      },
    }),
    [block, page, vertical, width, x]
  );
  const pan = usePanGesture(config);

  const style = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(x.get()), [0, width * 0.5], [1, 0.6], Extrapolation.CLAMP),
    transform: [vertical ? { translateY: x.get() } : { translateX: x.get() }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={style}>{children}</Animated.View>
    </GestureDetector>
  );
}
