import type { ReactNode } from "react";
import { Text, View, type ViewStyle } from "react-native";
import { color, font } from "../../theme/tokens";

type Props = {
  children: ReactNode;
  light?: boolean;
  leftIcon?: ReactNode;
  style?: ViewStyle;
};

export function SectionLabel({ children, light = false, leftIcon, style }: Props) {
  return (
    <View
      style={[
        { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 18, paddingBottom: 8 },
        style,
      ]}
    >
      {leftIcon}
      <Text
        accessibilityRole="header"
        style={{
          fontFamily: font.medium,
          fontSize: 13,
          color: light ? color.whiteAlpha.a60 : color.gray,
        }}
      >
        {children}
      </Text>
    </View>
  );
}
