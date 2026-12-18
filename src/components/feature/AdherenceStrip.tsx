import { Pressable, Text, View } from "react-native";
import { color, font } from "../../theme/tokens";
import { GlassCard } from "../primitives/GlassCard";
import { Icon } from "../primitives/Icon";
import { Pill } from "../primitives/Pill";
import { SectionLabel } from "../primitives/SectionLabel";

export type DayState = "taken" | "missed" | "today" | "upcoming";

type Props = {
  percent: number;
  streakDays: number;
  weekStates: DayState[];
  weekLabels?: string[];
  onPress?: () => void;
};

// Sunday-first to match dayjs's default `startOf("week")` used by the screens
// that feed this strip (and the adherence calendar). A Monday-first list here
// shifts the "today" marker onto the wrong column.
const DEFAULT_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

export function AdherenceStrip({
  percent,
  streakDays,
  weekStates,
  weekLabels = DEFAULT_LABELS,
  onPress,
}: Props) {
  return (
    <Pressable onPress={onPress}>
      <GlassCard variant="glassLight" style={{ padding: 18, marginTop: 18 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <View>
            <SectionLabel style={{ paddingTop: 0, paddingBottom: 0 }}>This week</SectionLabel>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 7, marginTop: 3 }}>
              <Text style={{ fontFamily: font.serif, fontSize: 27, color: color.forest, lineHeight: 28 }}>
                {percent}%
              </Text>
              <Text style={{ fontFamily: font.regular, fontSize: 12, color: color.gray }}>on track</Text>
            </View>
          </View>
          <Pill tone="pale" leftIcon={<Icon name="Flame" size={14} color={color.teal} />}>
            {streakDays}-day streak
          </Pill>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {weekLabels.map((d, i) => {
            const s = weekStates[i] ?? "upcoming";
            const bg =
              s === "taken"
                ? color.teal
                : s === "missed"
                  ? "rgba(0,0,0,0.07)"
                  : "transparent";
            const borderWidth = s === "today" ? 2 : s === "upcoming" ? 1.5 : 0;
            const borderStyle = s === "upcoming" ? "dashed" : "solid";
            const borderC = s === "today" ? color.teal : "rgba(0,0,0,0.18)";
            const labelColor = s === "today" ? color.teal : color.gray;
            return (
              <View key={i} style={{ alignItems: "center", gap: 7 }}>
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 11,
                    color: labelColor,
                    fontWeight: s === "today" ? "600" : "400",
                  }}
                >
                  {d}
                </Text>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: bg,
                    borderWidth,
                    borderColor: borderC,
                    borderStyle: borderStyle as "solid" | "dashed",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {s === "taken" ? <Icon name="Check" size={15} color="#fff" strokeWidth={2.6} /> : null}
                  {s === "missed" ? <Icon name="X" size={13} color={color.gray} strokeWidth={2.2} /> : null}
                  {s === "today" ? (
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color.teal }} />
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      </GlassCard>
    </Pressable>
  );
}
