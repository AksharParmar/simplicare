// Home: today's doses + the 'This week' adherence strip.
import { useFocusEffect } from "@react-navigation/native";
import dayjs from "dayjs";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth-context";
import { useStore } from "../../lib/store";
import { type Dose, expandDosesForDate, sortByTime, toMedication } from "../../lib/api/medications";
import { AdherenceStrip, type DayState } from "../../src/components/feature/AdherenceStrip";
import { MedRow } from "../../src/components/feature/MedRow";
import { NextDoseCard } from "../../src/components/feature/NextDoseCard";
import { LightBackground } from "../../src/components/layout/LightBackground";
import { Icon } from "../../src/components/primitives/Icon";
import { SectionLabel } from "../../src/components/primitives/SectionLabel";
import { Wordmark } from "../../src/components/primitives/Wordmark";
import { useProfilePhoto } from "../../src/hooks/useProfilePhoto";
import { color, font } from "../../src/theme/tokens";
import { type BucketKey, bucketIcon, greetingFor, todayLabel } from "../../src/utils/time";

const GROUPS: BucketKey[] = ["Morning", "Afternoon", "Evening", "Night"];

export default function HomeScreen() {
  const { user } = useAuth();
  const store = useStore();
  const router = useRouter();
  const [doses, setDoses] = useState<(Dose & { taken: boolean })[]>([]);
  const [loading, setLoading] = useState(false);
  const [weekStates, setWeekStates] = useState<DayState[]>([
    "upcoming",
    "upcoming",
    "upcoming",
    "upcoming",
    "upcoming",
    "upcoming",
    "upcoming",
  ]);
  const [streak, setStreak] = useState(0);

  const todayYMD = dayjs().format("YYYY-MM-DD");
  const { uri: photoUri, refresh: refreshPhoto } = useProfilePhoto();

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [docs, todayAdherence] = await Promise.all([
        store.meds.list(),
        store.adherence.listForDate(todayYMD),
      ]);
      // Per-dose taken state, keyed `${medId}@${time}` (matches Dose.key).
      const takenSet = new Set(
        todayAdherence.filter((a) => a.taken).map((a) => `${a.medId}@${a.time ?? ""}`)
      );
      const meds = sortByTime(docs.map((d) => toMedication(d, false)));
      // Only meds whose interval lands on today (daily meds always qualify).
      const allDoses = expandDosesForDate(meds, dayjs()).map((d) => ({
        ...d,
        taken: takenSet.has(d.key),
      }));
      setDoses(allDoses);

      await loadWeek(allDoses.length);
    } finally {
      setLoading(false);
    }
  }, [user, store, todayYMD]);

  const loadWeek = async (doseCount: number) => {
    const from = dayjs().startOf("week").format("YYYY-MM-DD");
    const to = dayjs().endOf("week").format("YYYY-MM-DD");
    const window = await store.adherence.listForWindow(from, to);

    const byDate: Record<string, { taken: number }> = {};
    window.forEach((a) => {
      if (!a.taken) return;
      byDate[a.date] = byDate[a.date] ?? { taken: 0 };
      byDate[a.date].taken += 1;
    });

    const start = dayjs().startOf("week");
    const todayIdx = dayjs().diff(start, "day");
    const states: DayState[] = [];
    let s = 0;
    for (let i = 0; i < 7; i++) {
      const date = start.add(i, "day");
      if (i === todayIdx) states.push("today");
      else if (i > todayIdx) states.push("upcoming");
      else if ((byDate[date.format("YYYY-MM-DD")]?.taken ?? 0) >= Math.max(1, Math.floor(doseCount / 2))) {
        states.push("taken");
        s += 1;
      } else states.push("missed");
    }
    setWeekStates(states);
    setStreak(s);
  };

  useEffect(() => {
    load();
  }, [load]);
  useFocusEffect(useCallback(() => {
    load();
    refreshPhoto();
  }, [load, refreshPhoto]));

  const totalTaken = useMemo(() => doses.filter((d) => d.taken).length, [doses]);
  const next = useMemo(() => doses.find((d) => !d.taken), [doses]);

  const onToggle = async (dose: Dose & { taken: boolean }) => {
    if (!user) return;
    const idx = doses.findIndex((d) => d.key === dose.key);
    if (idx < 0) return;
    const nextTaken = !dose.taken;
    const updated = [...doses];
    updated[idx] = { ...dose, taken: nextTaken };
    setDoses(updated);

    try {
      await store.adherence.setTaken({
        medId: dose.med.id,
        date: todayYMD,
        time: dose.timeHHmm,
        taken: nextTaken,
      });
    } catch {
      const reverted = [...doses];
      reverted[idx] = dose;
      setDoses(reverted);
    }
  };

  const percent = useMemo(() => {
    if (!doses.length) return 0;
    return Math.round((totalTaken / doses.length) * 100);
  }, [totalTaken, doses.length]);

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 110 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={load} tintColor={color.teal} />
          }
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: 4,
              paddingBottom: 18,
            }}
          >
            <Wordmark size={20} />
            <Pressable
              onPress={() => router.push("/(app)/profile" as never)}
              hitSlop={6}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: color.pale,
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
              }}
            >
              {photoUri ? (
                <Image source={{ uri: photoUri }} style={{ width: 38, height: 38 }} />
              ) : (
                <Icon name="User" size={18} color={color.forest} />
              )}
            </Pressable>
          </View>

          <View>
            <Text
              style={{
                fontFamily: font.serif,
                fontSize: 56,
                color: color.ink,
                lineHeight: 60,
                letterSpacing: -0.5,
              }}
            >
              {greetingFor((user?.name ?? "").trim().split(/\s+/)[0] || null)}
            </Text>
            <Text
              style={{
                fontFamily: font.regular,
                fontSize: 13,
                color: color.gray,
                marginTop: 8,
              }}
            >
              {todayLabel()} · {totalTaken} of {doses.length} taken
            </Text>
          </View>

          <AdherenceStrip
            percent={percent}
            streakDays={streak}
            weekStates={weekStates}
            onPress={() => router.push("/(app)/calendar" as never)}
          />

          {next ? (
            <NextDoseCard name={next.med.name} dose={next.med.dose} time={next.timeLabel} />
          ) : null}

          {doses.length === 0 ? (
            <EmptyState />
          ) : (
            GROUPS.map((g) => {
              const items = doses.filter((d) => d.group === g);
              if (!items.length) return null;
              return (
                <View key={g}>
                  <SectionLabel
                    leftIcon={<Icon name={bucketIcon(g)} size={13} color={color.gray} strokeWidth={1.8} />}
                    style={{ paddingTop: 20 }}
                  >
                    {g}
                  </SectionLabel>
                  <View style={[styles.card, { paddingHorizontal: 16 }]}>
                    {items.map((d, i) => (
                      <MedRow
                        key={d.key}
                        name={d.med.name}
                        timeLabel={d.timeLabel}
                        dose={d.med.dose}
                        taken={d.taken}
                        first={i === 0}
                        onToggle={() => onToggle(d)}
                        onOpen={() => router.push(`/(app)/medication/${d.med.id}` as never)}
                      />
                    ))}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

function EmptyState() {
  return (
    <View style={{ alignItems: "center", paddingTop: 64, paddingHorizontal: 16 }}>
      <Text
        style={{
          fontFamily: font.serif,
          fontSize: 32,
          color: color.ink,
          textAlign: "center",
          lineHeight: 36,
        }}
      >
        Nothing scheduled{"\n"}yet.
      </Text>
      <Text
        style={{
          fontFamily: font.regular,
          fontSize: 15,
          color: color.gray,
          textAlign: "center",
          marginTop: 12,
          maxWidth: 270,
          lineHeight: 22,
        }}
      >
        Tap the{" "}
        <Text style={{ fontFamily: font.medium, color: color.teal }}>+</Text>
        {" "}button below to add your first medication — we&apos;ll remind you when it&apos;s time.
      </Text>
      <View style={{ marginTop: 26, alignItems: "center", gap: 2 }}>
        <Icon name="ChevronDown" size={26} color={color.teal} strokeWidth={2} />
        <Icon name="ChevronDown" size={26} color="rgba(45,156,130,0.4)" strokeWidth={2} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.hairline,
    borderRadius: 22,
    shadowColor: color.forest,
    shadowOpacity: 0.04,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
});
