import dayjs from "dayjs";
import { useEffect, useRef } from "react";
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { usePressScale } from "../../hooks/usePressScale";
import { pressScale } from "../../theme/motion";
import { color, font, track } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Button } from "../primitives/Button";
import { GlassCard } from "../primitives/GlassCard";
import { Icon } from "../primitives/Icon";

type Props = {
  name: string;
  dose: string;
  time: string;
  // The dose's time today has already passed; shown as a quiet "overdue" note.
  overdue?: boolean;
  // Supplements: a passed time reads as "earlier today" in grey, never red.
  gentle?: boolean;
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

export function NextDoseCard({ name, dose, time, overdue, gentle, moreOverdue = 0, onOpen, onTake }: Props) {
  const press = usePressScale(pressScale.card);
  const armedAt = useRef(Number.POSITIVE_INFINITY);
  useEffect(() => {
    armedAt.current = Date.now() + ARM_DELAY_MS;
  }, []);
  // Softened danger tone: enough to notice, not an alarm.
  const lateColor = gentle ? color.gray : color.danger;
  const timeColor = overdue ? lateColor : gentle ? color.honey : color.accent;
  const lateNote = moreOverdue > 0 ? `${moreOverdue} more overdue` : null;
  const label = gentle ? "Up next" : "Next dose";
  return (
    <Animated.View style={press.style}>
      <GlassCard variant="glassLight" style={{ padding: 20, gap: 16 }}>
        {/* Body and the button are siblings, not nested: VoiceOver can't
            reach a button inside another accessible element. */}
        <Pressable
          onPress={onOpen}
          onPressIn={press.onPressIn}
          onPressOut={press.onPressOut}
          disabled={!onOpen}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${name}${gentle ? ", supplement" : ""}${dose ? `, ${dose}` : ""}, at ${time}${
            overdue ? (gentle ? ", earlier today" : ", overdue") : ""
          }${lateNote ? `. ${lateNote}` : ""}`}
          accessibilityHint={onOpen ? "Opens details" : undefined}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.gray }}>{label}</Text>
            <View style={{ flex: 1 }} />
            <Icon name="Clock" size={14} color={timeColor} strokeWidth={1.75} />
            <Text style={{ fontFamily: font.medium, fontSize: 15, color: timeColor, fontVariant: ["tabular-nums"] }}>
              {time}
              {overdue ? (gentle ? " · earlier today" : " · overdue") : ""}
            </Text>
          </View>
          <Text
            maxFontSizeMultiplier={1.4}
            style={{
              fontFamily: font.serif,
              fontSize: 30,
              lineHeight: 34,
              letterSpacing: track(30),
              color: color.forest,
              marginTop: 8,
            }}
            numberOfLines={2}
          >
            {name}
          </Text>
          {dose ? (
            <Text style={{ fontFamily: font.regular, fontSize: 15, color: color.textSecondary, marginTop: 4 }}>
              {dose}
            </Text>
          ) : null}
          {lateNote ? (
            <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.danger, marginTop: 8 }}>
              {lateNote}
            </Text>
          ) : null}
        </Pressable>
        {onTake ? (
          <Button
            haptic={null}
            onPress={() => {
              // The tail of the tap that took the previous dose.
              if (Date.now() < armedAt.current) return;
              haptic.success();
              onTake();
            }}
            leftIcon={<Icon name="Check" size={18} color={color.onAccent} strokeWidth={2.4} />}
          >
            {gentle ? "Mark done" : "Mark taken"}
          </Button>
        ) : null}
      </GlassCard>
    </Animated.View>
  );
}

// Shown in place of the next-dose card once every dose today is taken.
export function AllDoneCard({ count, lastTakenISO }: { count: number; lastTakenISO?: string }) {
  return (
    <GlassCard
      variant="glassLight"
      style={{ padding: 20, flexDirection: "row", alignItems: "center", gap: 16 }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: color.teal,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="Check" size={22} color={color.onAccent} strokeWidth={2.6} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.serif, fontSize: 26, letterSpacing: track(26), color: color.forest }}>
          All done for today
        </Text>
        <Text style={{ fontFamily: font.regular, fontSize: 15, color: color.textSecondary, marginTop: 4 }}>
          {count === 1 ? "1 dose taken" : `${count} doses taken`}
          {lastTakenISO ? `, the last at ${dayjs(lastTakenISO).format("h:mm A")}` : ""}
        </Text>
      </View>
    </GlassCard>
  );
}
