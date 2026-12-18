import { Pressable, View } from "react-native";
import { color } from "../../theme/tokens";

type Props = {
  value: boolean;
  onValueChange: (next: boolean) => void;
  accent?: string;
  disabled?: boolean;
};

export function Toggle({ value, onValueChange, accent = color.teal, disabled }: Props) {
  return (
    <Pressable
      onPress={() => !disabled && onValueChange(!value)}
      hitSlop={8}
      style={{
        width: 48,
        height: 28,
        borderRadius: 999,
        backgroundColor: value ? accent : "#D3D1C7",
        opacity: disabled ? 0.5 : 1,
        padding: 3,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          backgroundColor: "#fff",
          shadowColor: "#000",
          shadowOpacity: 0.2,
          shadowRadius: 3,
          shadowOffset: { width: 0, height: 1 },
          transform: [{ translateX: value ? 20 : 0 }],
        }}
      />
    </Pressable>
  );
}
