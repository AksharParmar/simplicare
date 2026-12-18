import type { ReactNode } from "react";
import { useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
} from "react-native";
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
  glass = false,
  right,
  multiline = false,
  editable = true,
}: Props) {
  const [focused, setFocused] = useState(false);

  const labelColor = glass ? color.whiteAlpha.a70 : color.gray;
  const textColor = glass ? "#FFFFFF" : color.ink;
  const placeholderColor = glass ? color.whiteAlpha.a60 : "#9A9890";

  const borderColor = focused
    ? color.teal
    : glass
      ? color.whiteAlpha.a30
      : color.inputBorder;
  const backgroundColor = glass ? color.whiteAlpha.a14 : color.surface;

  return (
    <View>
      <Text style={{ fontFamily: font.regular, fontSize: 13, color: labelColor, marginBottom: 7 }}>
        {label}
      </Text>
      <View
        style={[
          styles.wrap,
          {
            borderColor,
            backgroundColor,
            ...(focused && !glass
              ? {
                  shadowColor: color.teal,
                  shadowOpacity: 0.14,
                  shadowRadius: 0,
                  shadowOffset: { width: 0, height: 0 },
                }
              : null),
          },
        ]}
      >
        <TextInput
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
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.sm,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
  },
});
