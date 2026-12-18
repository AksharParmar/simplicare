import { Pressable, Text, View } from "react-native";
import { color, font } from "../../theme/tokens";
import { Check } from "../primitives/Check";
import { Icon } from "../primitives/Icon";

type Props = {
  name: string;
  timeLabel: string;
  dose: string;
  taken: boolean;
  first?: boolean;
  onToggle: () => void;
  onOpen?: () => void;
};

export function MedRow({ name, timeLabel, dose, taken, first, onToggle, onOpen }: Props) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingVertical: 13,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: "rgba(0,0,0,0.06)",
      }}
    >
      <Check done={taken} onPress={onToggle} />
      <Pressable
        onPress={onOpen}
        style={{ flex: 1, flexDirection: "column", gap: 2 }}
      >
        <Text
          style={{
            fontFamily: font.medium,
            fontSize: 16,
            color: taken ? color.gray : color.ink,
            textDecorationLine: taken ? "line-through" : "none",
          }}
          numberOfLines={1}
        >
          {name}
        </Text>
        <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }} numberOfLines={1}>
          {timeLabel} · {dose}
          {taken ? " · Taken" : ""}
        </Text>
      </Pressable>
      {onOpen ? (
        <Pressable onPress={onOpen} hitSlop={10} style={{ padding: 4 }}>
          <Icon name="ChevronRight" size={18} color="#C9C8C2" />
        </Pressable>
      ) : null}
    </View>
  );
}
