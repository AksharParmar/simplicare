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
        { flexDirection: "row", alignItems: "center", gap: 7, paddingTop: 18, paddingBottom: 8 },
        style,
      ]}
    >
      {leftIcon}
      <Text
        style={{
          fontFamily: font.medium,
          fontSize: 11,
          letterSpacing: 1,
          textTransform: "uppercase",
          color: light ? color.whiteAlpha.a60 : color.gray,
        }}
      >
        {children}
      </Text>
    </View>
  );
}
