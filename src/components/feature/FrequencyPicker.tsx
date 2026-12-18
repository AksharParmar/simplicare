import { Pressable, Text, View } from "react-native";
import { color, font, radius } from "../../theme/tokens";
import { intervalDaysOf } from "../../utils/time";

export type Freq = "once" | "twice" | "thrice" | "custom" | "everyX";

export const FREQ_OPTIONS: { v: Freq; l: string }[] = [
  { v: "once", l: "Once" },
  { v: "twice", l: "Twice" },
  { v: "thrice", l: "3×" },
  { v: "custom", l: "Custom" },
  { v: "everyX", l: "Every N" },
];

export function freqValue(freq: string): Freq {
  if (freq === "once" || freq === "twice" || freq === "thrice") return freq;
  if (intervalDaysOf(freq) !== null) return "everyX";
  return "custom";
}

type Props = {
  value: Freq;
  onChange: (next: Freq) => void;
};

export function FrequencyPicker({ value, onChange }: Props) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {FREQ_OPTIONS.map((o) => {
        const on = o.v === value;
        return (
          <Pressable
            key={o.v}
            onPress={() => onChange(o.v)}
            style={{
              flex: 1,
              height: 44,
              borderRadius: radius.sm,
              backgroundColor: on ? color.teal : color.surface,
              borderWidth: 1,
              borderColor: on ? color.teal : color.inputBorder,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 2,
            }}
          >
            <Text
              numberOfLines={1}
              style={{ fontFamily: font.medium, fontSize: 13, color: on ? "#fff" : color.ink }}
            >
              {o.l}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
