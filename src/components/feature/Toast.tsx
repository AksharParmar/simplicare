// App-wide floating toast: a compact glass pill that rises in near the bottom
// of the screen, sits for a moment, then sinks away. Replaces the status lines
// that used to render at the bottom of long scroll views (often off-screen when
// they appeared).
//
// Placement: bottom, not top. A top pill had to sit under the status bar /
// Dynamic Island, right where every screen's NavHeader (back button + title)
// lives, so it covered them. Down here it floats just above the tab bar on the
// tab screens, above the home indicator elsewhere, and above the keyboard when
// one is open. It never takes touches, except a toast with an action (Undo):
// then only the pill itself is tappable, never the strip around it.
//
// Motion is driven by a shared value rather than entering/exiting layout
// animations: those started from the wrong frame on the first render (the pill
// flashed mid-screen, then jumped) and fought animated styles over `opacity`.
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AccessibilityInfo, Keyboard, Platform, Pressable, Text, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { spring } from "../../theme/motion";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { GlassCard } from "../primitives/GlassCard";
import { Icon } from "../primitives/Icon";

type Kind = "info" | "error";
type ToastAction = { label: string; onPress: () => void };
type ToastFn = (kind: Kind, msg: string, opts?: { action?: ToastAction }) => void;

// A plain confirmation can go quickly; an error or an offer to undo has to
// stay long enough to read and reach.
const VISIBLE_MS = 2400;
const LONG_VISIBLE_MS = 5000;
// Space between the pill and whatever it floats above.
const GAP = 12;
// How far below its resting spot the pill starts / ends.
const RISE = 18;

const ToastContext = createContext<ToastFn>(() => {});

export function useToast(): ToastFn {
  return useContext(ToastContext);
}

// Height reserved at the bottom by the floating tab bar while it's on screen
// (0 otherwise), so toasts clear it. Set by FloatingTabBar.
let bottomClearance = 0;
const clearanceListeners = new Set<() => void>();

function subscribeClearance(listener: () => void) {
  clearanceListeners.add(listener);
  return () => {
    clearanceListeners.delete(listener);
  };
}

function getClearance() {
  return bottomClearance;
}

export function setToastBottomClearance(px: number): void {
  if (px === bottomClearance) return;
  bottomClearance = px;
  clearanceListeners.forEach((l) => l());
}

function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) =>
      setHeight(e.endCoordinates.height)
    );
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () =>
      setHeight(0)
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const clearance = useSyncExternalStore(subscribeClearance, getClearance, getClearance);
  const keyboard = useKeyboardHeight();
  const [toast, setToast] = useState<{ id: number; kind: Kind; msg: string; action?: ToastAction } | null>(
    null
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(0);
  // 0 = hidden (below its spot, transparent), 1 = resting.
  const progress = useSharedValue(0);

  // Unmount only the toast that just finished leaving, not a newer one.
  const clear = useCallback((id: number) => {
    setToast((t) => (t && t.id === id ? null : t));
  }, []);

  // Sinks back the way it came (same path in and out).
  const hide = useCallback(
    (id: number) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      progress.set(
        withSpring(0, spring.dismiss, (done) => {
          if (done) scheduleOnRN(clear, id);
        })
      );
    },
    [clear, progress]
  );

  const show = useCallback<ToastFn>(
    (kind, msg, opts) => {
      if (kind === "error") haptic.error();
      if (timer.current) clearTimeout(timer.current);
      nextId.current += 1;
      const id = nextId.current;
      const action = opts?.action;
      setToast({ id, kind, msg, action });
      // VoiceOver ignores live regions; Android reads the one below.
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibility(action ? `${msg}. ${action.label} available.` : msg);
      }
      // (Re)play the entrance from the bottom, even if a toast is showing.
      progress.set(0);
      progress.set(withSpring(1, spring.sheet));
      timer.current = setTimeout(() => hide(id), action || kind === "error" ? LONG_VISIBLE_MS : VISIBLE_MS);
    },
    [hide, progress]
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const pillStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: interpolate(p, [0, 0.6], [0, 1], Extrapolation.CLAMP),
      transform: [{ translateY: (1 - p) * RISE }, { scale: 0.96 + 0.04 * p }],
    };
  });

  const value = useMemo(() => show, [show]);

  const bottom = keyboard > 0 ? keyboard + GAP : Math.max(insets.bottom, clearance) + GAP;

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          left: 16,
          right: 16,
          bottom,
          alignItems: "center",
          zIndex: 1000,
          elevation: 1000,
        }}
      >
        {toast ? (
          <Animated.View
            style={pillStyle}
            pointerEvents={toast.action ? "auto" : "none"}
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
          >
            <GlassCard
              variant="glassLight"
              borderRadius={999}
              intensity={60}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingVertical: 10,
                paddingHorizontal: 16,
              }}
            >
              <Icon
                name={toast.kind === "error" ? "CircleAlert" : "Check"}
                size={16}
                color={toast.kind === "error" ? color.danger : color.teal}
                strokeWidth={2.2}
              />
              <Text
                style={{
                  fontFamily: font.medium,
                  fontSize: 14,
                  color: toast.kind === "error" ? color.danger : color.forest,
                  flexShrink: 1,
                }}
                numberOfLines={3}
              >
                {toast.msg}
              </Text>
              {toast.action ? (
                <Pressable
                  onPress={() => {
                    const { id, action } = toast;
                    haptic.light();
                    hide(id);
                    action?.onPress();
                  }}
                  hitSlop={{ top: 12, bottom: 12, left: 8, right: 12 }}
                  accessibilityRole="button"
                  accessibilityLabel={toast.action.label}
                  style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, paddingLeft: 8 })}
                >
                  <Text style={{ fontFamily: font.medium, fontSize: 14, color: color.teal2 }}>
                    {toast.action.label}
                  </Text>
                </Pressable>
              ) : null}
            </GlassCard>
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}
