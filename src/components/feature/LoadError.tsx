// Shown in place of a screen's content when its first load fails. A failed
// fetch must never fall through to an empty state: "No medications yet" on a
// network error tells someone they have nothing to take.
import { Text, View, type ViewStyle } from "react-native";
import { color, font, track } from "../../theme/tokens";
import { Button } from "../primitives/Button";
import { Icon } from "../primitives/Icon";

type Props = {
  title: string;
  onRetry: () => void;
  retrying?: boolean;
  style?: ViewStyle;
};

export function LoadError({ title, onRetry, retrying, style }: Props) {
  return (
    <View style={[{ alignItems: "center", paddingTop: 48, paddingHorizontal: 16 }, style]}>
      <Icon name="CircleAlert" size={28} color={color.danger} strokeWidth={1.75} />
      <Text
        accessibilityRole="header"
        style={{
          fontFamily: font.serif,
          fontSize: 26,
          letterSpacing: track(26),
          lineHeight: 30,
          color: color.ink,
          textAlign: "center",
          marginTop: 16,
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          fontFamily: font.regular,
          fontSize: 15,
          lineHeight: 22,
          color: color.textSecondary,
          textAlign: "center",
          marginTop: 8,
          maxWidth: 300,
        }}
      >
        Check your connection and try again. Nothing on your schedule has changed.
      </Text>
      <Button
        onPress={onRetry}
        loading={retrying}
        leftIcon={<Icon name="RotateCcw" size={18} color={color.onAccent} />}
        style={{ marginTop: 24, minWidth: 200 }}
        fullWidth={false}
      >
        Try again
      </Button>
    </View>
  );
}
