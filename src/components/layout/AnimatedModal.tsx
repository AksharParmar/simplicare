// Shell for the root transparent-modal routes (quick-add, delete-medication).
// The routes are registered with `animation: "none"`, so this component owns
// the whole motion: the scrim fades, a sheet springs up from the bottom (and
// can be dragged down to dismiss) or a dialog scales in. Closing always plays
// the exit before the route pops, including on Android's back button.
//
// The sheet follows Apple's fluid-interface rules: it tracks the finger 1:1,
// rubber-bands past its top, decides dismiss-vs-stay from where the flick
// *would* land (momentum projection), hands the finger's velocity to the
// spring that finishes the motion, and can be grabbed again mid-exit to
// cancel a dismissal the user didn't mean.
import { useRouter } from "expo-router";
import { type ReactNode, useCallback, useEffect, useMemo } from "react";
import {
  Alert,
  BackHandler,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { type PanGesture, type PanGestureConfig, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  cancelAnimation,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { project, rubberband, spring } from "../../theme/motion";
import { color } from "../../theme/tokens";

export type CloseModal = (then?: () => void) => void;

type Render = {
  // Plays the exit, then runs `then` (default: router.back()).
  close: CloseModal;
  // A user's own "close" (X / Cancel): asks first when `dirty`, then closes.
  requestClose: () => void;
  // Sheet only: wrap the grabber/header in <GestureDetector gesture={dragGesture}>
  // so it can be dragged down to dismiss (kept off the scrolling body).
  dragGesture: PanGesture;
};

type Props = {
  variant: "sheet" | "dialog";
  children: (r: Render) => ReactNode;
  // Blocks backdrop/back/drag dismissal (e.g. while saving).
  locked?: boolean;
  // Unsaved input: backdrop taps, back, drag-down and requestClose ask
  // before throwing it away.
  dirty?: boolean;
  discardTitle?: string;
};

export function SheetGrabber() {
  return (
    <View style={styles.grabberRow}>
      <View style={styles.grabber} />
    </View>
  );
}

// Dismiss when the flick would carry the sheet past this fraction of its height.
const DISMISS_FRACTION = 0.4;
// Rubber-band dimension for pulling the sheet up past its resting spot; the
// stretch approaches STRETCH * 0.55 (~24pt) however far the finger goes.
const STRETCH = 44;
// The sheet's travel below the screen edge when hidden (clears its shadow).
const OFFSCREEN_PAD = 40;

export function AnimatedModal({
  variant,
  children,
  locked = false,
  dirty = false,
  discardTitle = "Discard changes?",
}: Props) {
  const router = useRouter();
  const { height: windowH } = useWindowDimensions();
  const isSheet = variant === "sheet";

  // 0 = hidden, 1 = presented. Drives the entrance and tap-initiated exits.
  const progress = useSharedValue(0);
  // Finger offset (sheet only). Positive = pulled down.
  const drag = useSharedValue(0);
  const dragStart = useSharedValue(0);
  const sheetH = useSharedValue(windowH);
  const closing = useSharedValue(false);
  // A user-initiated exit can be grabbed and cancelled; a programmatic one
  // (e.g. after saving, with a follow-up navigation) can't.
  const cancellable = useSharedValue(false);
  const lockedSV = useSharedValue(locked);
  useEffect(() => {
    lockedSV.set(locked);
  }, [locked, lockedSV]);
  const dirtySV = useSharedValue(dirty);
  useEffect(() => {
    dirtySV.set(dirty);
  }, [dirty, dirtySV]);

  useEffect(() => {
    progress.set(withSpring(1, isSheet ? spring.sheet : spring.snappy));
  }, [isSheet, progress]);

  const finish = useCallback(
    (then?: () => void) => {
      if (then) then();
      else if (router.canGoBack()) router.back();
    },
    [router]
  );

  const close = useCallback<CloseModal>(
    (then) => {
      if (closing.get()) return;
      closing.set(true);
      cancellable.set(!then);
      // Starts from wherever the sheet is (mid-drag, mid-entrance).
      progress.set(
        withSpring(0, spring.dismiss, (done) => {
          if (done) scheduleOnRN(finish, then);
        })
      );
    },
    [cancellable, closing, finish, progress]
  );

  const confirmDiscard = useCallback(() => {
    Alert.alert(discardTitle, "What you've entered will be lost.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => close() },
    ]);
  }, [close, discardTitle]);

  const dismiss = useCallback(() => {
    if (lockedSV.get()) return;
    if (dirtySV.get()) confirmDiscard();
    else close();
  }, [close, confirmDiscard, dirtySV, lockedSV]);

  // Android back: animate out instead of an instant pop.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      dismiss();
      return true;
    });
    return () => sub.remove();
  }, [dismiss]);

  // Memoised: usePanGesture re-sends its config to the native handler and
  // re-shares its worklets whenever the config object changes. Inline, that
  // happened on every render of the route — i.e. on every keystroke in the
  // Quick Add form — loading the JS thread enough for the controlled name
  // field to drop characters when typing fast.
  const panConfig = useMemo<PanGestureConfig>(
    () => ({
      enabled: isSheet,
      activeOffsetY: 8,
      failOffsetX: [-20, 20],
      onActivate: (e) => {
        "worklet";
        if (closing.get()) {
          if (!cancellable.get()) return;
          // Caught mid-exit: cancel the dismissal and keep the sheet exactly
          // where it is on screen by folding the remaining exit into `drag`.
          closing.set(false);
        }
        cancelAnimation(progress);
        cancelAnimation(drag);
        const travel = sheetH.get() + OFFSCREEN_PAD;
        const onScreen = (1 - progress.get()) * travel + drag.get();
        progress.set(1);
        drag.set(onScreen);
        // Respect the grab offset: the sheet stays glued to the same point
        // under the finger (minus the activation slop already travelled).
        dragStart.set(onScreen - e.translationY);
      },
      onUpdate: (e) => {
        "worklet";
        if (closing.get()) return;
        const y = dragStart.get() + e.translationY;
        // 1:1 downward; progressive resistance upward.
        drag.set(y >= 0 ? y : rubberband(y, STRETCH));
      },
      onDeactivate: (e) => {
        "worklet";
        if (closing.get()) return;
        const h = sheetH.get();
        const landing = drag.get() + project(e.velocityY);
        if (landing > h * DISMISS_FRACTION && !lockedSV.get() && dirtySV.get()) {
          // Unsaved input: settle back and ask, rather than throw it away.
          drag.set(withSpring(0, { ...spring.fling, velocity: e.velocityY }));
          scheduleOnRN(confirmDiscard);
          return;
        }
        if (landing > h * DISMISS_FRACTION && !lockedSV.get()) {
          // Hand the finger's velocity to the exit so there's no seam.
          closing.set(true);
          cancellable.set(true);
          drag.set(
            withSpring(
              h + OFFSCREEN_PAD,
              { ...spring.dismiss, velocity: e.velocityY },
              (done) => {
                if (done) scheduleOnRN(finish, undefined);
              }
            )
          );
          return;
        }
        // Momentum-carrying release: a touch of bounce as it settles home.
        drag.set(withSpring(0, { ...spring.fling, velocity: e.velocityY }));
      },
    }),
    [isSheet, cancellable, closing, confirmDiscard, dirtySV, drag, dragStart, finish, lockedSV, progress, sheetH]
  );
  const pan = usePanGesture(panConfig);

  const scrimStyle = useAnimatedStyle(() => {
    const p = progress.get();
    if (!isSheet) return { opacity: interpolate(p, [0, 1], [0, 1], Extrapolation.CLAMP) };
    // Dims with the sheet's actual position, so a drag lightens the scrim.
    const travel = sheetH.get() + OFFSCREEN_PAD;
    const shown = 1 - ((1 - p) * travel + Math.max(0, drag.get())) / travel;
    return { opacity: interpolate(shown, [0, 1], [0, 1], Extrapolation.CLAMP) };
  });

  const cardStyle = useAnimatedStyle(() => {
    const p = progress.get();
    if (isSheet) {
      return {
        transform: [{ translateY: (1 - p) * (sheetH.get() + OFFSCREEN_PAD) + drag.get() }],
      };
    }
    // Dialog materialises: fades and grows in from the centre together.
    return {
      opacity: interpolate(p, [0, 0.6], [0, 1], Extrapolation.CLAMP),
      transform: [{ scale: 0.94 + 0.06 * p }],
    };
  });

  const onCardLayout = useCallback(
    (e: LayoutChangeEvent) => {
      sheetH.set(e.nativeEvent.layout.height);
    },
    [sheetH]
  );

  return (
    <View style={{ flex: 1 }}>
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: color.forestScrim }, scrimStyle]}
      >
        {/* Screen readers close with the escape gesture / back instead. */}
        <Pressable
          style={{ flex: 1 }}
          onPress={dismiss}
          accessible={false}
          importantForAccessibility="no"
        />
      </Animated.View>
      <View
        pointerEvents="box-none"
        style={{ flex: 1, justifyContent: isSheet ? "flex-end" : "center" }}
      >
        {/* flexShrink lets a tall sheet (or one lifted by the keyboard) give
            up height to its scrolling body instead of running off-screen. */}
        {/* accessibilityViewIsModal keeps VoiceOver inside the card; the
            two-finger scrub (escape) dismisses like a backdrop tap. */}
        <Animated.View
          onLayout={onCardLayout}
          style={[styles.card, cardStyle]}
          accessibilityViewIsModal
          onAccessibilityEscape={dismiss}
        >
          {children({ close, requestClose: dismiss, dragGesture: pan })}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexShrink: 1 },
  grabberRow: { alignItems: "center", paddingTop: 2, paddingBottom: 10 },
  grabber: { width: 38, height: 5, borderRadius: 3, backgroundColor: "rgba(0,0,0,0.16)" },
});
