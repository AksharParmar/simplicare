import { Pressable, View } from "react-native";
import { color } from "../../theme/tokens";
import { Icon } from "./Icon";

type Props = {
  done: boolean;
  onPress?: () => void;
  size?: number;
  accent?: string;
};

export function Check({ done, onPress, size = 26, accent = color.teal }: Props) {
  const Wrap = onPress ? Pressable : View;
  return (
    <Wrap
      onPress={onPress}
      hitSlop={10}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1.5,
        borderColor: accent,
        backgroundColor: done ? color.pale : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {done ? <Icon name="Check" size={Math.round(size * 0.55)} color={accent} strokeWidth={2.6} /> : null}
    </Wrap>
  );
}
