// Medication detail view.
import { useFocusEffect } from "@react-navigation/native";
import dayjs from "dayjs";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { type Medication, toMedication } from "../../../../lib/api/medications";
import { useStore } from "../../../../lib/store";
import { LightBackground } from "../../../../src/components/layout/LightBackground";
import { NavHeader } from "../../../../src/components/layout/NavHeader";
import { Icon } from "../../../../src/components/primitives/Icon";
import { Pill } from "../../../../src/components/primitives/Pill";
import { SectionLabel } from "../../../../src/components/primitives/SectionLabel";
import { color, font } from "../../../../src/theme/tokens";

type DayMark = "taken" | "missed" | "future";

const WEEK_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

function MiniGraph({ days }: { days: DayMark[] }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end", height: 56 }}>
      {days.map((d, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: d === "taken" ? "100%" : "42%",
            borderRadius: 6,
            backgroundColor:
              d === "taken"
                ? color.teal
                : d === "missed"
                  ? "rgba(0,0,0,0.08)"
                  : "rgba(0,0,0,0.03)",
          }}
        />
      ))}
    </View>
  );
}

// Build this medication's taken/missed marks for the current week (Sunday-first,
// matching the home strip and adherence calendar). Future days are left neutral
// and excluded from the percentage so a fresh week doesn't read as "missed".
function buildWeek(takenDates: Set<string>): { marks: DayMark[]; percent: number; todayIdx: number } {
  const start = dayjs().startOf("week");
  const todayIdx = dayjs().diff(start, "day");
  const marks: DayMark[] = [];
  let taken = 0;
  for (let i = 0; i < 7; i++) {
    const ymd = start.add(i, "day").format("YYYY-MM-DD");
    if (i > todayIdx) marks.push("future");
    else if (takenDates.has(ymd)) {
      marks.push("taken");
      taken += 1;
    } else marks.push("missed");
  }
  const percent = Math.round((taken / (todayIdx + 1)) * 100);
  return { marks, percent, todayIdx };
}

export default function MedicationDetail() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const store = useStore();
  const [med, setMed] = useState<Medication | null>(null);
  const [loading, setLoading] = useState(true);
  const [week, setWeek] = useState<{ marks: DayMark[]; percent: number; todayIdx: number }>({
    marks: ["future", "future", "future", "future", "future", "future", "future"],
    percent: 0,
    todayIdx: dayjs().day(),
  });

  const load = useCallback(async () => {
    if (!params.id) return;
    setLoading(true);
    try {
      const doc = await store.meds.get(params.id);
      setMed(toMedication(doc, false));

      const start = dayjs().startOf("week");
      const from = start.format("YYYY-MM-DD");
      const to = start.add(6, "day").format("YYYY-MM-DD");
      const adh = await store.adherence.listForWindow(from, to);
      const takenDates = new Set(
        adh.filter((a) => a.taken && a.medId === params.id).map((a) => a.date)
      );
      setWeek(buildWeek(takenDates));
    } finally {
      setLoading(false);
    }
  }, [params.id, store]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading || !med) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={color.teal} />
        </SafeAreaView>
      </LightBackground>
    );
  }

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 110 }}
          showsVerticalScrollIndicator={false}
        >
          <NavHeader
            onBack={() => router.back()}
            right={
              <Pressable
                onPress={() => router.push(`/(app)/medication/${med.id}/edit` as never)}
                hitSlop={8}
              >
                <Icon name="Pencil" size={20} color={color.teal} />
              </Pressable>
            }
          />

          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginTop: 8 }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 15,
                backgroundColor: color.pale,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="Pill" size={26} color={color.teal} strokeWidth={1.8} />
            </View>
            <Text
              style={{
                fontFamily: font.serif,
                fontSize: 34,
                color: color.ink,
                flex: 1,
                lineHeight: 38,
              }}
            >
              {med.name}
            </Text>
          </View>

          <View style={{ flexDirection: "row", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
            <Pill>{med.dose}</Pill>
            <Pill tone="sage">{med.freq}</Pill>
            <Pill leftIcon={<Icon name="Clock" size={13} color={color.forest} strokeWidth={1.8} />}>
              {med.time}
            </Pill>
          </View>

          {med.note ? (
            <View style={[styles.card, { padding: 16, marginTop: 18 }]}>
              <SectionLabel style={{ paddingTop: 0, paddingBottom: 6 }}>Instructions</SectionLabel>
              <Text style={{ fontFamily: font.regular, fontSize: 15, color: color.ink, lineHeight: 22 }}>
                {med.note}
              </Text>
            </View>
          ) : null}

          <View style={[styles.card, { padding: 18, marginTop: 16 }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
              <SectionLabel style={{ paddingTop: 0, paddingBottom: 0 }}>This week</SectionLabel>
              <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.teal }}>
                {week.percent}% taken
              </Text>
            </View>
            <MiniGraph days={week.marks} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
              {WEEK_LABELS.map((d, i) => (
                <Text
                  key={i}
                  style={{
                    fontFamily: i === week.todayIdx ? font.medium : font.regular,
                    fontSize: 12,
                    color: i === week.todayIdx ? color.teal : color.gray,
                    flex: 1,
                    textAlign: "center",
                  }}
                >
                  {d}
                </Text>
              ))}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.hairline,
    borderRadius: 22,
  },
});
