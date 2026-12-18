import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { usePressScale } from "../../hooks/usePressScale";
import { pressScale } from "../../theme/motion";
import { color, font } from "../../theme/tokens";
import { Check } from "../primitives/Check";
import { GlassCard } from "../primitives/GlassCard";
import { Icon } from "../primitives/Icon";
import { SectionLabel } from "../primitives/SectionLabel";

type Props = {
  name: string;
  dose: string;
  time: string;
  // Tapping the card body opens the medication.
  onOpen?: () => void;
  // Marks this dose taken straight from the hero card.
  onTake?: () => void;
};

export function NextDoseCard({ name, dose, time, onOpen, onTake }: Props) {
  const press = usePressScale(pressScale.card);
  return (
    <Animated.View style={[{ marginTop: 20 }, press.style]}>
      <Pressable
        onPress={onOpen}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        disabled={!onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Next dose: ${name}, ${dose}, at ${time}`}
      >
        <GlassCard
          variant="glassLight"
          style={{
            padding: 18,
            paddingHorizontal: 20,
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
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
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
              <Text
                style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, flexShrink: 1 }}
                numberOfLines={1}
              >
                {dose}
              </Text>
              <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }}>·</Text>
              <Icon name="Clock" size={13} color={color.teal} strokeWidth={1.8} />
              <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.teal }}>{time}</Text>
            </View>
          </View>
          {onTake ? (
            <View style={{ alignItems: "center", gap: 4 }}>
              <Check done={false} onPress={onTake} size={40} />
              <Text style={{ fontFamily: font.medium, fontSize: 11, color: color.teal }}>Take</Text>
            </View>
          ) : null}
        </GlassCard>
      </Pressable>
    </Animated.View>
  );
}

// Shown in place of the next-dose card once every dose today is taken.
export function AllDoneCard({ count }: { count: number }) {
  return (
    <GlassCard
      variant="glassLight"
      style={{
        padding: 18,
        paddingHorizontal: 20,
        marginTop: 20,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: color.teal,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="Check" size={22} color="#fff" strokeWidth={2.6} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.serif, fontSize: 22, color: color.forest }}>
          All done for today
        </Text>
        <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginTop: 2 }}>
          {count === 1 ? "Your dose is" : `All ${count} doses are`} checked off. Nice work.
        </Text>
      </View>
    </GlassCard>
  );
}
