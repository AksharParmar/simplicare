import type { ReactNode } from "react";
import { Text, View, type ViewStyle } from "react-native";
import { color, font } from "../../theme/tokens";

type Tone = "pale" | "sage" | "glass" | "accent";

type Props = {
  children: ReactNode;
  tone?: Tone;
  leftIcon?: ReactNode;
  style?: ViewStyle;
};

const tones: Record<Tone, { background: string; color: string; borderColor?: string }> = {
  pale: { background: color.pale, color: color.forest },
  sage: { background: color.sage, color: color.forest },
  glass: { background: color.whiteAlpha.a16, color: "#FFFFFF", borderColor: color.whiteAlpha.a30 },
  accent: { background: color.accent, color: color.onAccent },
};

export function Pill({ children, tone = "pale", leftIcon, style }: Props) {
  const t = tones[tone];
  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingHorizontal: 12,
          paddingVertical: 4,
          borderRadius: 999,
          backgroundColor: t.background,
          ...(t.borderColor ? { borderWidth: 1, borderColor: t.borderColor } : null),
        },
        style,
      ]}
    >
      {leftIcon ? <View>{leftIcon}</View> : null}
      <Text style={{ fontFamily: font.medium, fontSize: 12, color: t.color }}>{children}</Text>
    </View>
  );
}
