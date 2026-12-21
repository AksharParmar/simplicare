// Home: today's doses + the 'This week' adherence strip.
import dayjs, { type Dayjs } from "dayjs";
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
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../../lib/auth-context";
import { useStore } from "../../../lib/store";
import {
  type Dose,
  earliestCreatedDay,
  expandDosesForDate,
  indexTaken,
  type Medication,
  outcomeOf,
  sortByTime,
  type TakenIndex,
  tallyDay,
  toMedication,
} from "../../../lib/api/medications";
import { AdherenceStrip, type DayState } from "../../../src/components/feature/AdherenceStrip";
import { MedRow } from "../../../src/components/feature/MedRow";
import { LoadError } from "../../../src/components/feature/LoadError";
import { AllDoneCard, NextDoseCard } from "../../../src/components/feature/NextDoseCard";
import { useToast } from "../../../src/components/feature/Toast";
import { LightBackground } from "../../../src/components/layout/LightBackground";
import { Button } from "../../../src/components/primitives/Button";
import { Icon } from "../../../src/components/primitives/Icon";
import { SectionLabel } from "../../../src/components/primitives/SectionLabel";
import { Wordmark } from "../../../src/components/primitives/Wordmark";
import { usePressScale } from "../../../src/hooks/usePressScale";
import { useProfilePhoto } from "../../../src/hooks/useProfilePhoto";
import { pressScale } from "../../../src/theme/motion";
import { color, font, track } from "../../../src/theme/tokens";
import { type BucketKey, bucketIcon } from "../../../src/utils/time";

const GROUPS: BucketKey[] = ["Morning", "Afternoon", "Evening", "Night"];

// First paint only: sections rise in, a beat apart. There are deliberately no
// layout transitions on this list: when a med is deleted, springy layout
// glides left sections and cards overlapping for a moment while they settled.
// One short fade-and-rise for the whole content block on first paint; the
// sections don't each fly in on their own.
const rise = FadeInDown.duration(320).withInitialValues({ transform: [{ translateY: 8 }] });

type DoseRow = Dose & { taken: boolean; takenAtISO?: string };

// How far back the streak looks. Never further than the first med's creation.
const STREAK_LOOKBACK_DAYS = 90;

// Everything in the week strip and streak except today, which is derived
// live from today's doses so checking the last one updates both at once.
type History = {
  // Sunday-first; today's slot holds "today" as a placeholder.
  states: DayState[];
  todayIdx: number;
  // Consecutive fully-taken days ending yesterday. Days with nothing
  // scheduled are skipped (they neither extend nor break the run).
  runBeforeToday: number;
  // This week's doses before today, so the strip's percent covers the week
  // to date (today's part is added live from today's doses).
  weekBefore: { scheduled: number; taken: number };
};

function buildHistory(meds: Medication[], index: TakenIndex, from: Dayjs): History {
  const today = dayjs().startOf("day");
  const start = today.startOf("week");
  const todayIdx = today.diff(start, "day");
  const states: DayState[] = [];
  const weekBefore = { scheduled: 0, taken: 0 };
  for (let i = 0; i < 7; i++) {
    const date = start.add(i, "day");
    if (i === todayIdx) states.push("today");
    else if (i > todayIdx) states.push("upcoming");
    else {
      const tally = tallyDay(meds, date, index);
      weekBefore.scheduled += tally.scheduled;
      weekBefore.taken += Math.min(tally.taken, tally.scheduled);
      states.push(outcomeOf(tally));
    }
  }
  let run = 0;
  for (let d = today.subtract(1, "day"); !d.isBefore(from, "day"); d = d.subtract(1, "day")) {
    const outcome = outcomeOf(tallyDay(meds, d, index));
    if (outcome === "missed") break;
    if (outcome === "taken") run += 1;
  }
  return { states, todayIdx, runBeforeToday: run, weekBefore };
}

export default function HomeScreen() {
  const { user } = useAuth();
  const store = useStore();
  const router = useRouter();
  const toast = useToast();
  const [doses, setDoses] = useState<DoseRow[]>([]);
  const [medCount, setMedCount] = useState(0);
  // Set only when the first load fails (nothing to show yet). A failed
  // refresh keeps the last good data on screen.
  const [loadError, setLoadError] = useState(false);
  const hasData = useRef(false);
  // `loaded` gates the first paint (so the empty state never flashes before
  // data arrives); `refreshing` is only for a user's pull, so background
  // focus refreshes don't spin the pull-to-refresh indicator every time.
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Re-tapping the Home tab scrolls back to the top.
  useScrollToTop(scrollRef);
  const avatarPress = usePressScale(pressScale.icon);
  const [history, setHistory] = useState<History>({
    states: ["upcoming", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming"],
    todayIdx: dayjs().day(),
    runBeforeToday: 0,
    weekBefore: { scheduled: 0, taken: 0 },
  });
  // Ticks each minute so the next-dose card notices when its time passes.
  const [nowHHmm, setNowHHmm] = useState(() => dayjs().format("HH:mm"));
  useEffect(() => {
    const id = setInterval(() => setNowHHmm(dayjs().format("HH:mm")), 60_000);
    return () => clearInterval(id);
  }, []);

  const todayYMD = dayjs().format("YYYY-MM-DD");
  const { uri: photoUri, refresh: refreshPhoto } = useProfilePhoto();

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const docs = await store.meds.list();
      const meds = sortByTime(docs.map((d) => toMedication(d, false)));
      // One fetch covers today, this week and the streak lookback — but never
      // reaches before the first med existed (those days are neutral anyway).
      const today = dayjs().startOf("day");
      let from = today.subtract(STREAK_LOOKBACK_DAYS, "day");
      const earliest = earliestCreatedDay(meds);
      if (earliest && earliest.isAfter(from)) from = earliest;
      const weekStart = today.startOf("week");
      if (weekStart.isBefore(from)) from = weekStart;
      const window = await store.adherence.listForWindow(from.format("YYYY-MM-DD"), todayYMD);
      // Per-dose taken state and when it was taken, keyed `${medId}@${time}`
      // (matches Dose.key).
      const takenAt = new Map<string, string | undefined>(
        window
          .filter((a) => a.taken && a.date === todayYMD)
          .map((a) => [`${a.medId}@${a.time ?? ""}`, a.takenAtISO])
      );
      // Only meds whose interval lands on today (daily meds always qualify).
      const allDoses: DoseRow[] = expandDosesForDate(meds, today).map((d) => ({
        ...d,
        taken: takenAt.has(d.key),
        takenAtISO: takenAt.get(d.key),
      }));
      setDoses(allDoses);
      setMedCount(meds.length);
      setHistory(buildHistory(meds, indexTaken(window), from));
      hasData.current = true;
      setLoadError(false);
      return true;
    } catch (e) {
      if (__DEV__) console.warn("[home] load failed", e);
      if (!hasData.current) setLoadError(true);
      return false;
    } finally {
      setLoaded(true);
    }
  }, [user, store, todayYMD]);

  const onPullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const ok = await load();
      if (!ok && hasData.current) toast("error", "Couldn't refresh. Showing what was last loaded.");
    } finally {
      setRefreshing(false);
    }
  }, [load, toast]);

  // Runs on first focus too, so there's no separate mount-time load.
  useFocusEffect(useCallback(() => {
    load();
    refreshPhoto();
  }, [load, refreshPhoto]));

  const totalTaken = useMemo(() => doses.filter((d) => d.taken).length, [doses]);
  const next = useMemo(() => doses.find((d) => !d.taken), [doses]);
  // Other doses whose time has passed untaken, so one missed dose holding the
  // hero card doesn't hide that later ones are late too.
  const moreOverdue = useMemo(
    () => doses.filter((d) => !d.taken && d.timeHHmm < nowHHmm && d.key !== next?.key).length,
    [doses, nowHHmm, next]
  );
  // Today counts (strip + streak) once every dose scheduled today is taken.
  const todayDone = doses.length > 0 && totalTaken === doses.length;
  const weekStates = useMemo(
    () =>
      history.states.map((s, i): DayState =>
        i === history.todayIdx ? (todayDone ? "taken" : "today") : s
      ),
    [history, todayDone]
  );
  const streak = history.runBeforeToday + (todayDone ? 1 : 0);

  // Updates one dose by key (never from a snapshot, so a rollback can't undo
  // other doses checked in the meantime), then saves it.
  const setTaken = async (dose: Dose, taken: boolean): Promise<boolean> => {
    if (!user) return false;
    const apply = (value: boolean) => {
      const at = value ? new Date().toISOString() : undefined;
      setDoses((prev) => prev.map((d) => (d.key === dose.key ? { ...d, taken: value, takenAtISO: at } : d)));
    };
    apply(taken);
    try {
      await store.adherence.setTaken({
        medId: dose.med.id,
        date: todayYMD,
        time: dose.timeHHmm,
        taken,
      });
      return true;
    } catch {
      apply(!taken);
      toast("error", `Couldn't save ${dose.med.name}. Check your connection and try again.`);
      return false;
    }
  };

  const onToggle = async (dose: DoseRow) => {
    const nextTaken = !dose.taken;
    const ok = await setTaken(dose, nextTaken);
    // A stray tap on a medication app matters: every "taken" can be undone.
    if (ok && nextTaken) {
      toast("info", `${dose.med.name} marked taken`, {
        action: { label: "Undo", onPress: () => void setTaken(dose, false) },
      });
    }
  };

  const percent = useMemo(() => {
    const scheduled = history.weekBefore.scheduled + doses.length;
    if (!scheduled) return 0;
    return Math.round(((history.weekBefore.taken + totalTaken) / scheduled) * 100);
  }, [history.weekBefore, totalTaken, doses.length]);

  const allDone = doses.length > 0 && !next;

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 120 }}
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
              paddingBottom: 20,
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
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: color.pale,
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}
              >
                {photoUri ? (
                  <Image source={{ uri: photoUri }} style={{ width: 40, height: 40 }} />
                ) : (
                  <Icon name="User" size={18} color={color.forest} />
                )}
              </Pressable>
            </Animated.View>
          </View>

          {/* The title names the day: this screen is "today", not a greeting. */}
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.4}
            style={{
              fontFamily: font.serif,
              fontSize: 38,
              lineHeight: 42,
              letterSpacing: track(38),
              color: color.ink,
            }}
          >
            {todayTitle()}
          </Text>
          <Text
            style={{
              fontFamily: font.regular,
              fontSize: 15,
              color: color.textSecondary,
              marginTop: 4,
              fontVariant: ["tabular-nums"],
            }}
          >
            {!loaded || loadError || doses.length === 0
              ? " "
              : allDone
                ? `All ${doses.length} doses taken`
                : `${totalTaken} of ${doses.length} doses taken`}
          </Text>

          {/* Nothing below renders until the first load lands, so the empty
              state can't flash on launch. */}
          {!loaded ? null : loadError ? (
            <Animated.View entering={rise}>
              <LoadError title="Couldn't load today's doses" onRetry={onPullRefresh} retrying={refreshing} />
            </Animated.View>
          ) : doses.length === 0 ? (
            <Animated.View entering={rise}>
              <EmptyState
                hasMeds={medCount > 0}
                onAdd={() => router.push("/quick-add" as never)}
                onScan={() => router.push("/(app)/scan" as never)}
                onOpenMeds={() => router.push("/(app)/medications" as never)}
              />
            </Animated.View>
          ) : (
            <Animated.View entering={rise}>
              {/* The one rich element on the screen. Swaps fade in without an
                  exit animation: an exiting card lingers as a ghost over
                  whatever reflows into its place. */}
              {next ? (
                <Animated.View key={next.key} entering={FadeIn.duration(260)}>
                  <NextDoseCard
                    name={next.med.name}
                    dose={next.med.dose}
                    time={next.timeLabel}
                    overdue={next.timeHHmm < nowHHmm}
                    moreOverdue={moreOverdue}
                    onOpen={() => router.push(`/(app)/medication/${next.med.id}` as never)}
                    onTake={() => onToggle(next)}
                  />
                </Animated.View>
              ) : (
                <Animated.View key="all-done" entering={FadeIn.duration(260)}>
                  <AllDoneCard count={doses.length} lastTakenISO={lastTakenISO(doses)} />
                </Animated.View>
              )}

              {GROUPS.map((g) => {
                const items = doses.filter((d) => d.group === g);
                if (!items.length) return null;
                return (
                  <View key={g}>
                    <SectionLabel
                      leftIcon={<Icon name={bucketIcon(g)} size={14} color={color.gray} strokeWidth={1.75} />}
                      style={{ paddingTop: 24 }}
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
                          takenAtISO={d.takenAtISO}
                          late={!d.taken && d.timeHHmm < nowHHmm}
                          first={i === 0}
                          onToggle={() => onToggle(d)}
                          onOpen={() => router.push(`/(app)/medication/${d.med.id}` as never)}
                        />
                      ))}
                    </View>
                  </View>
                );
              })}

              <AdherenceStrip
                percent={percent}
                streakDays={streak}
                weekStates={weekStates}
                todayIdx={history.todayIdx}
                onPress={() => router.push("/(app)/calendar" as never)}
              />
            </Animated.View>
          )}
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

// "Sunday, December 20"
function todayTitle(): string {
  return dayjs().format("dddd, MMMM D");
}

function lastTakenISO(doses: DoseRow[]): string | undefined {
  return doses.reduce<string | undefined>(
    (latest, d) => (d.takenAtISO && (!latest || d.takenAtISO > latest) ? d.takenAtISO : latest),
    undefined
  );
}

function EmptyState({
  hasMeds,
  onAdd,
  onScan,
  onOpenMeds,
}: {
  hasMeds: boolean;
  onAdd: () => void;
  onScan: () => void;
  onOpenMeds: () => void;
}) {
  // Meds exist but none land on today (an every-few-days med's day off).
  if (hasMeds) {
    return (
      <View style={{ alignItems: "center", paddingTop: 56, paddingHorizontal: 16 }}>
        <Icon name="Check" size={28} color={color.teal} strokeWidth={1.75} />
        <Text
          accessibilityRole="header"
          style={{
            fontFamily: font.serif,
            fontSize: 32,
            letterSpacing: track(32),
            color: color.ink,
            textAlign: "center",
            lineHeight: 36,
            marginTop: 16,
          }}
        >
          Nothing due today
        </Text>
        <Text
          style={{
            fontFamily: font.regular,
            fontSize: 15,
            color: color.textSecondary,
            textAlign: "center",
            marginTop: 12,
            maxWidth: 280,
            lineHeight: 22,
          }}
        >
          None of your medications are scheduled for today.
        </Text>
        <Button variant="ghost" onPress={onOpenMeds} style={{ marginTop: 24, minWidth: 240 }} fullWidth={false}>
          See your medications
        </Button>
      </View>
    );
  }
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
          letterSpacing: track(32),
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
        leftIcon={<Icon name="Plus" size={18} color={color.onAccent} />}
        style={{ marginTop: 24, minWidth: 240 }}
        fullWidth={false}
      >
        Add medication
      </Button>
      <Button
        variant="ghost"
        onPress={onScan}
        leftIcon={<Icon name="Camera" size={18} color={color.accent} />}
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
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
});
