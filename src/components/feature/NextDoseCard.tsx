import { Text, View } from "react-native";
import { color, font } from "../../theme/tokens";
import { GlassCard } from "../primitives/GlassCard";
import { Icon } from "../primitives/Icon";
import { SectionLabel } from "../primitives/SectionLabel";

type Props = {
  name: string;
  dose: string;
  time: string;
};

export function NextDoseCard({ name, dose, time }: Props) {
  return (
    <GlassCard
      variant="glassLight"
      style={{
        padding: 18,
        paddingHorizontal: 20,
        marginTop: 20,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <View style={{ flex: 1 }}>
        <SectionLabel style={{ paddingTop: 0, paddingBottom: 0 }}>Next dose</SectionLabel>
        <Text
          style={{
            fontFamily: font.serif,
            fontSize: 22,
            color: color.forest,
            marginTop: 3,
          }}
          numberOfLines={1}
        >
          {name}
        </Text>
        <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginTop: 2 }} numberOfLines={1}>
          {dose}
        </Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="Clock" size={16} color={color.teal} strokeWidth={1.8} />
        <Text style={{ fontFamily: font.medium, fontSize: 15, color: color.teal }}>{time}</Text>
      </View>
    </GlassCard>
  );
}
