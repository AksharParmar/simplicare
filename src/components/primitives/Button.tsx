import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from "react-native";
import Animated from "react-native-reanimated";
import { usePressScale } from "../../hooks/usePressScale";
import { pressScale } from "../../theme/motion";
import { color, radius, type } from "../../theme/tokens";
import { haptic as haptics, type HapticKind } from "../../utils/haptics";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Variant = "primary" | "ghost" | "glass" | "danger" | "dangerSolid";

type Props = {
  children: ReactNode;
  onPress?: (e: GestureResponderEvent) => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  leftIcon?: ReactNode;
  style?: ViewStyle | ViewStyle[];
  fullWidth?: boolean;
  // Feedback fired on press. Pass `null` when the screen fires its own.
  haptic?: HapticKind | null;
};

export function Button({
  children,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  leftIcon,
  style,
  fullWidth = true,
  haptic = "light",
}: Props) {
  const isDisabled = disabled || loading;
  const press = usePressScale(pressScale.button);

  const variantStyle: ViewStyle =
    variant === "primary"
      ? { backgroundColor: color.accent }
      : variant === "ghost"
        ? { borderWidth: 1, borderColor: color.accent, backgroundColor: "transparent" }
        : variant === "glass"
          ? {
              backgroundColor: color.whiteAlpha.a16,
              borderWidth: 1,
              borderColor: color.whiteAlpha.a34,
            }
          : variant === "danger"
            ? {
                borderWidth: 1,
                borderColor: "rgba(192,73,47,0.45)",
                backgroundColor: "transparent",
              }
            : { backgroundColor: color.danger };

  const labelColor =
    variant === "primary" || variant === "glass" || variant === "dangerSolid"
      ? color.onAccent
      : variant === "danger"
        ? color.danger
        : color.accent;
  // The label stays mounted (hidden) under the spinner, so the button keeps
  // its width and its name for screen readers while loading.
  const name = typeof children === "string" ? children : undefined;

  return (
    <AnimatedPressable
      onPress={(e) => {
        if (haptic) haptics[haptic]();
        onPress?.(e);
      }}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        {
          // minHeight, not height: large Dynamic Type grows the button
          // instead of clipping its label.
          minHeight: 54,
          paddingVertical: 12,
          borderRadius: radius.sm,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: 8,
          paddingHorizontal: 18,
          width: fullWidth ? "100%" : undefined,
          opacity: isDisabled ? 0.55 : 1,
        },
        variantStyle,
        style as ViewStyle,
        press.style,
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1, opacity: loading ? 0 : 1 }}>
        {leftIcon ? <View>{leftIcon}</View> : null}
        <Text
          style={{
            fontFamily: type.button.fontFamily,
            fontSize: type.button.fontSize,
            color: labelColor,
            textAlign: "center",
            flexShrink: 1,
          }}
        >
          {children}
        </Text>
      </View>
      {loading ? (
        <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={labelColor} />
        </View>
      ) : null}
    </AnimatedPressable>
  );
}
