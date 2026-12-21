import { useEffect, useRef } from "react";
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { usePressScale } from "../../hooks/usePressScale";
import { pressScale } from "../../theme/motion";
import { color, font, track } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Check } from "../primitives/Check";
import { GlassCard } from "../primitives/GlassCard";
import { Icon } from "../primitives/Icon";
import { SectionLabel } from "../primitives/SectionLabel";
import { Tappable } from "../primitives/Tappable";

type Props = {
  name: string;
  dose: string;
  time: string;
  // The dose's time today has already passed — shown as a quiet "overdue" note.
  overdue?: boolean;
  // Other doses today that are past due and untaken.
  moreOverdue?: number;
  // Tapping the card body opens the medication.
  onOpen?: () => void;
  // Marks this dose taken straight from the hero card.
  onTake?: () => void;
};

// After a take, the next dose's card mounts with its Take button under the
// same finger. Taps landing this soon after mount are the tail of the last one.
const ARM_DELAY_MS = 500;

export function NextDoseCard({ name, dose, time, overdue, moreOverdue = 0, onOpen, onTake }: Props) {
  const press = usePressScale(pressScale.card);
  const armedAt = useRef(Number.POSITIVE_INFINITY);
  useEffect(() => {
    armedAt.current = Date.now() + ARM_DELAY_MS;
  }, []);
  // Softened danger tone: enough to notice, not an alarm.
  const timeColor = overdue ? color.danger : color.accent;
  const lateNote = moreOverdue > 0 ? `${moreOverdue} more overdue` : null;
  return (
    <Animated.View style={[{ marginTop: 20 }, press.style]}>
      <GlassCard
        variant="glassLight"
        style={{
          paddingVertical: 16,
          paddingLeft: 20,
          paddingRight: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        }}
      >
        {/* Body and Take are siblings, not nested: VoiceOver can't reach a
            button inside another accessible element. */}
        <Pressable
          onPress={onOpen}
          onPressIn={press.onPressIn}
          onPressOut={press.onPressOut}
          disabled={!onOpen}
          accessibilityRole="button"
          accessibilityLabel={`Next dose: ${name}, ${dose}, at ${time}${overdue ? ", overdue" : ""}${
            lateNote ? `. ${lateNote}` : ""
          }`}
          accessibilityHint={onOpen ? "Opens medication details" : undefined}
          style={{ flex: 1 }}
        >
          <SectionLabel style={{ paddingTop: 0, paddingBottom: 0 }}>Next dose</SectionLabel>
          <Text
            style={{
              fontFamily: font.serif,
              fontSize: 22,
              letterSpacing: track(22),
              color: color.forest,
              marginTop: 4,
            }}
            numberOfLines={2}
          >
            {name}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6, marginTop: 4 }}>
            <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, flexShrink: 1 }}>
              {dose}
            </Text>
            <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }}>·</Text>
            <Icon name="Clock" size={13} color={timeColor} strokeWidth={1.8} />
            <Text style={{ fontFamily: font.medium, fontSize: 13, color: timeColor, fontVariant: ["tabular-nums"] }}>
              {time}
            </Text>
            {overdue ? (
              <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.danger }}>overdue</Text>
            ) : null}
          </View>
          {lateNote ? (
            <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.danger, marginTop: 4 }}>
              {lateNote}
            </Text>
          ) : null}
        </Pressable>
        {onTake ? (
          <Tappable
            scaleTo={pressScale.icon}
            onPress={() => {
              if (Date.now() < armedAt.current) return;
              haptic.success();
              onTake();
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Mark ${name} taken`}
            style={{ alignItems: "center", justifyContent: "center", gap: 4, minWidth: 48, minHeight: 48 }}
          >
            <Check done={false} size={40} />
            <Text style={{ fontFamily: font.medium, fontSize: 12, color: color.accent }}>Take</Text>
          </Tappable>
        ) : null}
      </GlassCard>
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
        <Text style={{ fontFamily: font.serif, fontSize: 22, letterSpacing: track(22), color: color.forest }}>
          All done for today
        </Text>
        <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginTop: 2 }}>
          {count === 1 ? "Your dose is" : `All ${count} doses are`} checked off. Nice work.
        </Text>
      </View>
    </GlassCard>
  );
}
