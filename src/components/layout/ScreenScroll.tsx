import type { ReactNode } from "react";
import { ScrollView, View, type ScrollViewProps, type ViewStyle } from "react-native";

type Props = ScrollViewProps & {
  children: ReactNode;
  contentStyle?: ViewStyle;
  bottomPad?: number;
  paddingHorizontal?: number;
  paddingTop?: number;
};

export function ScreenScroll({
  children,
  contentStyle,
  bottomPad = 110,
  paddingHorizontal = 24,
  paddingTop = 0,
  ...rest
}: Props) {
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        { paddingHorizontal, paddingTop, paddingBottom: bottomPad },
        contentStyle,
      ]}
      {...rest}
    >
      <View>{children}</View>
    </ScrollView>
  );
}
