// App-wide floating toast: a glass pill that springs down from the top, sits
// for a moment, then lifts away. Replaces the status lines that used to render
// at the bottom of long scroll views (often off-screen when they appeared).
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Text, View } from "react-native";
import Animated, { FadeOutUp, SlideInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { GlassCard } from "../primitives/GlassCard";
import { Icon } from "../primitives/Icon";

type Kind = "info" | "error";
type ToastFn = (kind: Kind, msg: string) => void;

const VISIBLE_MS = 2400;

const ToastContext = createContext<ToastFn>(() => {});

export function useToast(): ToastFn {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  // `id` re-keys the view so a new toast replays its entrance.
  const [toast, setToast] = useState<{ id: number; kind: Kind; msg: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(0);

  const show = useCallback<ToastFn>((kind, msg) => {
    if (kind === "error") haptic.error();
    if (timer.current) clearTimeout(timer.current);
    nextId.current += 1;
    setToast({ id: nextId.current, kind, msg });
    timer.current = setTimeout(() => setToast(null), VISIBLE_MS);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View
        pointerEvents="none"
        style={{ position: "absolute", top: insets.top + 8, left: 16, right: 16, alignItems: "center" }}
      >
        {toast ? (
          <Animated.View
            key={toast.id}
            entering={SlideInUp.springify().damping(20).stiffness(220)}
            exiting={FadeOutUp.duration(200)}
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
                paddingVertical: 11,
                paddingHorizontal: 16,
              }}
            >
              <Icon
                name={toast.kind === "error" ? "Info" : "Check"}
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
                numberOfLines={2}
              >
                {toast.msg}
              </Text>
            </GlassCard>
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}
