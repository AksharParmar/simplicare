// Home: today's doses + the 'This week' adherence strip.
import dayjs from "dayjs";
import { useFocusEffect, useRouter, useScrollToTop } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../../lib/auth-context";
import { useStore } from "../../../lib/store";
import { type Dose, expandDosesForDate, sortByTime, toMedication } from "../../../lib/api/medications";
import { AdherenceStrip, type DayState } from "../../../src/components/feature/AdherenceStrip";
import { MedRow } from "../../../src/components/feature/MedRow";
import { AllDoneCard, NextDoseCard } from "../../../src/components/feature/NextDoseCard";
import { LightBackground } from "../../../src/components/layout/LightBackground";
import { Button } from "../../../src/components/primitives/Button";
import { Icon } from "../../../src/components/primitives/Icon";
import { SectionLabel } from "../../../src/components/primitives/SectionLabel";
import { Wordmark } from "../../../src/components/primitives/Wordmark";
import { usePressScale } from "../../../src/hooks/usePressScale";
import { useProfilePhoto } from "../../../src/hooks/useProfilePhoto";
import { pressScale } from "../../../src/theme/motion";
import { color, font } from "../../../src/theme/tokens";
import { type BucketKey, bucketIcon, greetingFor, todayLabel } from "../../../src/utils/time";

const GROUPS: BucketKey[] = ["Morning", "Afternoon", "Evening", "Night"];

// Cards that come and go (next dose ↔ all done) cross-fade while the list
// below glides instead of jumping.
const glide = LinearTransition.springify().damping(24).stiffness(240);
// First paint only: sections rise in, a beat apart.
const rise = (i: number) => FadeInDown.duration(380).delay(i * 70);

export default function HomeScreen() {
  const { user } = useAuth();
  const store = useStore();
  const router = useRouter();
  const [doses, setDoses] = useState<(Dose & { taken: boolean })[]>([]);
  // `loaded` gates the first paint (so the empty state never flashes before
  // data arrives); `refreshing` is only for a user's pull, so background
  // focus refreshes don't spin the pull-to-refresh indicator every time.
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Re-tapping the Home tab scrolls back to the top.
  useScrollToTop(scrollRef);
  const avatarPress = usePressScale(pressScale.icon);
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
      setLoaded(true);
    }
  }, [user, store, todayYMD]);

  const onPullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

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
          ref={scrollRef}
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 110 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onPullRefresh} tintColor={color.teal} />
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
            <Animated.View style={avatarPress.style}>
              <Pressable
                onPress={() => router.push("/(app)/profile" as never)}
                onPressIn={avatarPress.onPressIn}
                onPressOut={avatarPress.onPressOut}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Your profile"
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
            </Animated.View>
          </View>

          <Animated.View entering={rise(0)}>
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
              {loaded
                ? `${todayLabel()} · ${totalTaken} of ${doses.length} taken`
                : todayLabel()}
            </Text>
          </Animated.View>

          {/* Nothing below renders until the first load lands, so the empty
              state can't flash on launch and the sections rise in together. */}
          {!loaded ? null : (
            <>
              {doses.length > 0 || streak > 0 ? (
                <Animated.View entering={rise(1)} layout={glide}>
                  <AdherenceStrip
                    percent={percent}
                    streakDays={streak}
                    weekStates={weekStates}
                    onPress={() => router.push("/(app)/calendar" as never)}
                  />
                </Animated.View>
              ) : null}

              {next ? (
                <Animated.View
                  key={next.key}
                  entering={FadeIn.duration(260)}
                  exiting={FadeOut.duration(160)}
                  layout={glide}
                >
                  <NextDoseCard
                    name={next.med.name}
                    dose={next.med.dose}
                    time={next.timeLabel}
                    onOpen={() => router.push(`/(app)/medication/${next.med.id}` as never)}
                    onTake={() => onToggle(next)}
                  />
                </Animated.View>
              ) : doses.length > 0 ? (
                <Animated.View
                  key="all-done"
                  entering={FadeInDown.duration(320)}
                  exiting={FadeOut.duration(160)}
                  layout={glide}
                >
                  <AllDoneCard count={doses.length} />
                </Animated.View>
              ) : null}
            </>
          )}

          {!loaded ? null : doses.length === 0 ? (
            <Animated.View entering={rise(1)}>
              <EmptyState
                onAdd={() => router.push("/quick-add" as never)}
                onScan={() => router.push("/(app)/scan" as never)}
              />
            </Animated.View>
          ) : (
            GROUPS.map((g, gi) => {
              const items = doses.filter((d) => d.group === g);
              if (!items.length) return null;
              return (
                <Animated.View key={g} entering={rise(gi + 2)} layout={glide}>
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
                </Animated.View>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

function EmptyState({ onAdd, onScan }: { onAdd: () => void; onScan: () => void }) {
  return (
    <View style={{ alignItems: "center", paddingTop: 56, paddingHorizontal: 16 }}>
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: color.pale,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 18,
        }}
      >
        <Icon name="Pill" size={30} color={color.teal} strokeWidth={1.8} />
      </View>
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
          maxWidth: 280,
          lineHeight: 22,
        }}
      >
        Add your first medication and we&apos;ll remind you when it&apos;s time.
      </Text>
      <Button
        onPress={onAdd}
        leftIcon={<Icon name="Plus" size={18} color="#fff" />}
        style={{ marginTop: 24, minWidth: 240 }}
        fullWidth={false}
      >
        Add medication
      </Button>
      <Button
        variant="ghost"
        onPress={onScan}
        leftIcon={<Icon name="Camera" size={18} color={color.teal} />}
        style={{ marginTop: 10, minWidth: 240 }}
        fullWidth={false}
      >
        Scan a label
      </Button>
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
