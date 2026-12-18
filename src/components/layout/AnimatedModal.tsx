// Shell for the root transparent-modal routes (quick-add, delete-medication).
// The routes are registered with `animation: "none"`, so this component owns
// the whole motion: the scrim fades, a sheet springs up from the bottom (and
// can be dragged down to dismiss) or a dialog scales in. Closing always plays
// the exit before the route pops, including on Android's back button.
import { useRouter } from "expo-router";
import { type ReactNode, useCallback, useEffect } from "react";
import {
  BackHandler,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { type PanGesture, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { spring, timing } from "../../theme/motion";
import { color } from "../../theme/tokens";

export type CloseModal = (then?: () => void) => void;

type Render = {
  // Plays the exit, then runs `then` (default: router.back()).
  close: CloseModal;
  // Sheet only: wrap the grabber/header in <GestureDetector gesture={dragGesture}>
  // so it can be dragged down to dismiss (kept off the scrolling body).
  dragGesture: PanGesture;
};

type Props = {
  variant: "sheet" | "dialog";
  children: (r: Render) => ReactNode;
  // Blocks backdrop/back/drag dismissal (e.g. while saving).
  locked?: boolean;
};

export function SheetGrabber() {
  return (
    <View style={styles.grabberRow}>
      <View style={styles.grabber} />
    </View>
  );
}

// Drag further than this (or flick faster) to dismiss the sheet.
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 900;

export function AnimatedModal({ variant, children, locked = false }: Props) {
  const router = useRouter();
  const { height: windowH } = useWindowDimensions();
  const isSheet = variant === "sheet";

  const progress = useSharedValue(0);
  const drag = useSharedValue(0);
  const sheetH = useSharedValue(windowH);
  const closing = useSharedValue(false);
  const lockedSV = useSharedValue(locked);
  useEffect(() => {
    lockedSV.set(locked);
  }, [locked, lockedSV]);

  useEffect(() => {
    progress.set(isSheet ? withSpring(1, spring.sheet) : withSpring(1, spring.snappy));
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
      progress.set(
        withTiming(0, timing.exit, (done) => {
          if (done) scheduleOnRN(finish, then);
        })
      );
    },
    [closing, finish, progress]
  );

  const dismiss = useCallback(() => {
    if (!lockedSV.get()) close();
  }, [close, lockedSV]);

  // Android back: animate out instead of an instant pop.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      dismiss();
      return true;
    });
    return () => sub.remove();
  }, [dismiss]);

  const pan = usePanGesture({
    enabled: isSheet,
    activeOffsetY: 8,
    failOffsetX: [-20, 20],
    onUpdate: (e) => {
      "worklet";
      // Follows the finger downward; resists (rubber-bands) upward.
      drag.set(e.translationY > 0 ? e.translationY : e.translationY * 0.15);
    },
    onDeactivate: (e) => {
      "worklet";
      const flung = e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY;
      if (flung && !lockedSV.get()) {
        // Leave the drag offset in place; the exit carries the sheet on down.
        scheduleOnRN(close);
        return;
      }
      drag.set(withSpring(0, { ...spring.sheet, velocity: e.velocityY }));
    },
  });

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0, 1], [0, 1], Extrapolation.CLAMP),
  }));

  const cardStyle = useAnimatedStyle(() => {
    const p = progress.get();
    if (isSheet) {
      return {
        transform: [{ translateY: (1 - p) * (sheetH.get() + 40) + Math.max(-24, drag.get()) }],
      };
    }
    return {
      opacity: interpolate(p, [0, 0.6], [0, 1], Extrapolation.CLAMP),
      transform: [{ scale: 0.94 + 0.06 * p }],
    };
  });

  const onCardLayout = (e: LayoutChangeEvent) => {
    sheetH.set(e.nativeEvent.layout.height);
  };

  return (
    <View style={{ flex: 1 }}>
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: color.forestScrim }, scrimStyle]}
      >
        <Pressable style={{ flex: 1 }} onPress={dismiss} accessibilityLabel="Close" />
      </Animated.View>
      <View
        pointerEvents="box-none"
        style={{ flex: 1, justifyContent: isSheet ? "flex-end" : "center" }}
      >
        <Animated.View onLayout={onCardLayout} style={cardStyle}>
          {children({ close, dragGesture: pan })}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grabberRow: { alignItems: "center", paddingTop: 2, paddingBottom: 10 },
  grabber: { width: 38, height: 5, borderRadius: 3, backgroundColor: "rgba(0,0,0,0.16)" },
});
