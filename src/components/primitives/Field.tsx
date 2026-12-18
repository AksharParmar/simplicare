import type { ReactNode, Ref } from "react";
import { useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputInstance,
  type TextInputProps,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { timing } from "../../theme/motion";
import { color, font, radius } from "../../theme/tokens";

type Props = {
  label: string;
  value?: string;
  onChangeText?: (v: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: TextInputProps["autoCapitalize"];
  autoComplete?: TextInputProps["autoComplete"];
  textContentType?: TextInputProps["textContentType"];
  // Defaults to off for emails and passwords, on otherwise. Turn it off for
  // anything the keyboard shouldn't "fix" (drug names, dosages).
  autoCorrect?: boolean;
  spellCheck?: boolean;
  returnKeyType?: TextInputProps["returnKeyType"];
  onSubmitEditing?: () => void;
  // "submit" keeps the keyboard up when the return key moves to the next field.
  submitBehavior?: TextInputProps["submitBehavior"];
  inputRef?: Ref<TextInputInstance>;
  autoFocus?: boolean;
  // Defaults to `label`.
  accessibilityLabel?: string;
  accessibilityHint?: string;
  glass?: boolean;
  right?: ReactNode;
  multiline?: boolean;
  editable?: boolean;
};

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
  autoCapitalize = "none",
  autoComplete,
  textContentType,
  autoCorrect,
  spellCheck,
  returnKeyType,
  onSubmitEditing,
  submitBehavior,
  inputRef,
  autoFocus,
  accessibilityLabel,
  accessibilityHint,
  glass = false,
  right,
  multiline = false,
  editable = true,
}: Props) {
  const credential = secureTextEntry || keyboardType === "email-address";
  const correct = autoCorrect ?? !credential;
  const [focused, setFocused] = useState(false);

  const labelColor = glass ? color.whiteAlpha.a70 : color.gray;
  const textColor = glass ? "#FFFFFF" : color.ink;
  const placeholderColor = glass ? color.whiteAlpha.a60 : "#9A9890";

  const idleBorder = glass ? color.whiteAlpha.a30 : color.inputBorder;
  const backgroundColor = glass ? color.whiteAlpha.a14 : color.surface;

  // Border colour and a soft focus ring ease in/out instead of snapping.
  const focus = useSharedValue(0);
  useEffect(() => {
    focus.set(withTiming(focused ? 1 : 0, timing.fast));
  }, [focused, focus]);
  const borderStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(focus.value, [0, 1], [idleBorder, color.teal]),
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: focus.value,
    transform: [{ scale: 0.985 + 0.015 * focus.value }],
  }));

  return (
    <View>
      {/* The input announces the label itself; don't read it twice. */}
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no"
        style={{ fontFamily: font.regular, fontSize: 13, color: labelColor, marginBottom: 7 }}
      >
        {label}
      </Text>
      <View>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ring,
            { borderColor: glass ? color.whiteAlpha.a22 : color.tealFocusRing },
            ringStyle,
          ]}
        />
        <Animated.View style={[styles.wrap, { backgroundColor }, borderStyle]}>
          <TextInput
            ref={inputRef}
            value={value}
            onChangeText={onChangeText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={placeholder}
            placeholderTextColor={placeholderColor}
            secureTextEntry={secureTextEntry}
            keyboardType={keyboardType}
            autoCapitalize={autoCapitalize}
            autoComplete={autoComplete}
            textContentType={textContentType}
            autoCorrect={correct}
            spellCheck={spellCheck ?? correct}
            returnKeyType={returnKeyType}
            onSubmitEditing={onSubmitEditing}
            submitBehavior={submitBehavior}
            autoFocus={autoFocus}
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityHint={accessibilityHint}
            multiline={multiline}
            editable={editable}
            style={{
              flex: 1,
              fontFamily: font.regular,
              fontSize: 16,
              color: textColor,
              paddingHorizontal: 15,
              height: multiline ? undefined : 52,
              minHeight: multiline ? 80 : undefined,
              paddingVertical: multiline ? 12 : 0,
            }}
          />
          {right ? <View style={{ paddingRight: 12 }}>{right}</View> : null}
        </Animated.View>
      </View>
    </View>
  );
}

// A form-level error line. It always reserves one line of height, so the
// message appearing doesn't shove the button below it out from under the
// user's finger; it fades in and out instead of popping.
// Reserves two lines (most messages wrap to at most two on a phone), so the
// button below never shifts when an error appears or clears.
export function FormError({ message, glass = false }: { message: string | null; glass?: boolean }) {
  return (
    <View style={{ minHeight: 36 }}>
      {message ? (
        <Animated.Text
          entering={FadeIn.duration(160)}
          exiting={FadeOut.duration(120)}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          numberOfLines={2}
          style={{
            fontFamily: font.regular,
            fontSize: 13,
            lineHeight: 18,
            color: glass ? "#FFC1B5" : color.danger,
          }}
        >
          {message}
        </Animated.Text>
      ) : null}
    </View>
  );
}

const RING = 3;

const styles = StyleSheet.create({
  ring: {
    position: "absolute",
    top: -RING,
    left: -RING,
    right: -RING,
    bottom: -RING,
    borderRadius: radius.sm + RING,
    borderWidth: RING,
  },
  wrap: {
    borderRadius: radius.sm,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
  },
});
