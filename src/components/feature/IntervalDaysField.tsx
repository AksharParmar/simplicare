import { Pressable, Text, View } from "react-native";
import { color, font, radius } from "../../theme/tokens";
import { Icon } from "../primitives/Icon";

type Props = {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
};

export function IntervalDaysField({ value, onChange, min = 2, max = 90 }: Props) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const dec = () => onChange(clamp(value - 1));
  const inc = () => onChange(clamp(value + 1));

  return (
    <View style={{ gap: 7 }}>
      <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }}>Repeat interval</Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: color.surface,
          borderWidth: 1,
          borderColor: color.inputBorder,
          borderRadius: radius.sm,
          paddingHorizontal: 8,
          paddingVertical: 8,
        }}
      >
        <Stepper icon="Minus" onPress={dec} disabled={value <= min} />
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text style={{ fontFamily: font.serif, fontSize: 20, color: color.ink }}>
            Every {value} {value === 1 ? "day" : "days"}
          </Text>
        </View>
        <Stepper icon="Plus" onPress={inc} disabled={value >= max} />
      </View>
    </View>
  );
}

function Stepper({
  icon,
  onPress,
  disabled,
}: {
  icon: "Minus" | "Plus";
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={{
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: disabled ? color.pale : color.teal,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Icon name={icon} size={20} color={disabled ? color.gray : "#fff"} strokeWidth={2.4} />
    </Pressable>
  );
}
