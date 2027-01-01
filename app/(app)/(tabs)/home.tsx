// Home: today's doses + the 'This week' adherence strip.
import { replaceEqualDeep } from "@tanstack/react-query";
import dayjs, { type Dayjs } from "dayjs";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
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
import { cancelFollowUp } from "../../../lib/notifications";
import { useStore } from "../../../lib/store";
import {
  type Dose,
  earliestCreatedDay,
  expandDosesForDate,
  indexTaken,
  courseProgress,
  type Medication,
  outcomeOf,
  sortByTime,
  type TakenIndex,
  tallyDay,
  toMedication,
} from "../../../lib/api/medications";
import { buildDayStats, computeStreaks } from "../../../lib/api/stats";
import { AdherenceStrip, type DayState } from "../../../src/components/feature/AdherenceStrip";
import { MedRow } from "../../../src/components/feature/MedRow";
import { LoadError } from "../../../src/components/feature/LoadError";
import { AllDoneCard, NextDoseCard } from "../../../src/components/feature/NextDoseCard";
import { useToast } from "../../../src/components/feature/Toast";
import { TzBanner } from "../../../src/components/feature/TzBanner";
import { LightBackground } from "../../../src/components/layout/LightBackground";
import { ScrollToTop } from "../../../src/components/navigation/ScrollToTop";
import { Button } from "../../../src/components/primitives/Button";
import { Icon } from "../../../src/components/primitives/Icon";
import { SectionLabel } from "../../../src/components/primitives/SectionLabel";
import { Wordmark } from "../../../src/components/primitives/Wordmark";
import { useFocusPref } from "../../../src/hooks/useFocusPref";
import { usePressScale } from "../../../src/hooks/usePressScale";
import { useProfilePhoto } from "../../../src/hooks/useProfilePhoto";
import { pressScale } from "../../../src/theme/motion";
import { color, font, track } from "../../../src/theme/tokens";
import { haptic } from "../../../src/utils/haptics";
import { focusCopy } from "../../../src/utils/item-kind";
import { type BucketKey, bucketIcon, dayAndOffset, formatHHmmTo12h } from "../../../src/utils/time";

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
  // Same streak rule as the Stats screen; today is added live by the caller.
  const run = computeStreaks(buildDayStats(meds, index, from, today, "00:00").slice(0, -1)).current;
  return { states, todayIdx, runBeforeToday: run, weekBefore };
}

export default function HomeScreen() {
  const { user } = useAuth();
  const store = useStore();
  const router = useRouter();
  const toast = useToast();
  const focus = useFocusPref();
  const copy = focusCopy(focus);
  const [doses, setDoses] = useState<DoseRow[]>([]);
  // As-needed items aren't scheduled, so they sit apart with today's log.
  const [prn, setPrn] = useState<{ med: Medication; logged: string[] }[]>([]);
  const [streakScope, setStreakScope] = useState<"all" | "medications">("all");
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
  const drawnAt = dayAndOffset();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const { uri: photoUri, refresh: refreshPhoto } = useProfilePhoto();

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const docs = await store.meds.list();
      const meds = sortByTime(docs.map((d) => toMedication(d, false)));
      // One fetch covers today, this week and the streak lookback, but never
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
      // A reload that finds nothing new keeps the old objects, so Home isn't
      // redrawn every time it comes into focus.
      setDoses((prev) => replaceEqualDeep(prev, allDoses));
      setMedCount(meds.length);
      const asNeeded = meds
        .filter((m) => m.asNeeded)
        .map((m) => ({
          med: m,
          logged: window
            .filter((a) => a.taken && a.medId === m.id && a.date === todayYMD && a.time)
            .map((a) => a.time as string)
            .sort(),
        }));
      setPrn((prev) => replaceEqualDeep(prev, asNeeded));
      // With both kinds, the streak and week strip follow medications only, so
      // a skipped supplement never breaks a medication streak.
      const hasMeds = meds.some((m) => m.kind === "medication");
      const hasSupps = meds.some((m) => m.kind === "supplement");
      const streakMeds = hasMeds && hasSupps ? meds.filter((m) => m.kind === "medication") : meds;
      setStreakScope(hasMeds && hasSupps ? "medications" : "all");
      const loadedHistory = buildHistory(streakMeds, indexTaken(window), from);
      setHistory((prev) => replaceEqualDeep(prev, loadedHistory));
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
    // Nothing else redraws Home when the day or the time zone has changed, and
    // `load` and the checkboxes would still use the old date. Drawing again
    // changes `drawnAt`, which runs this again with today's `load`.
    if (dayAndOffset() !== drawnAt) return redraw();
    load();
    refreshPhoto();
  }, [drawnAt, load, refreshPhoto]));

  const totalTaken = useMemo(() => doses.filter((d) => d.taken).length, [doses]);
  const next = useMemo(() => doses.find((d) => !d.taken), [doses]);
  // A supplement's passed time is never "late": it reads as earlier today.
  const isLate = useCallback(
    (d: DoseRow) => !d.taken && d.med.kind !== "supplement" && d.timeHHmm < nowHHmm,
    [nowHHmm]
  );
  // Other doses whose time has passed untaken, so one missed dose holding the
  // hero card doesn't hide that later ones are late too.
  const moreOverdue = useMemo(
    () => doses.filter((d) => isLate(d) && d.key !== next?.key).length,
    [doses, isLate, next]
  );
  // Today counts (strip + streak) once every dose in scope is taken.
  const scoped = streakScope === "medications" ? doses.filter((d) => d.med.kind === "medication") : doses;
  const todayDone = scoped.length > 0 && scoped.every((d) => d.taken);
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
      if (taken) cancelFollowUp(dose.med.id, todayYMD, dose.timeHHmm);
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

  // Several supplements at one time of day can be checked off together.
  const onMarkAll = async (group: DoseRow[]) => {
    haptic.success();
    const results = await Promise.all(group.map((d) => setTaken(d, true)));
    const done = results.filter(Boolean).length;
    if (done > 0) {
      toast("info", `${done} supplement${done === 1 ? "" : "s"} marked taken`, {
        action: {
          label: "Undo",
          onPress: () => group.forEach((d, i) => results[i] && void setTaken(d, false)),
        },
      });
    }
  };

  // Logging an as-needed dose records the time it was taken. Nothing more:
  // the app never says when another dose is OK.
  const onLog = async (med: Medication) => {
    if (!user) return;
    const time = dayjs().format("HH:mm");
    haptic.success();
    setPrn((prev) =>
      prev.map((p) => (p.med.id === med.id ? { ...p, logged: [...new Set([...p.logged, time])].sort() } : p))
    );
    try {
      await store.adherence.setTaken({ medId: med.id, date: todayYMD, time, taken: true });
    } catch {
      toast("error", `Couldn't log ${med.name}. Check your connection and try again.`);
      load();
    }
  };

  // Labels only earn their space when the day mixes both kinds.
  const mixed = useMemo(
    () => doses.some((d) => d.med.kind === "supplement") && doses.some((d) => d.med.kind === "medication"),
    [doses]
  );

  const percent = useMemo(() => {
    const scheduled = history.weekBefore.scheduled + doses.length;
    if (!scheduled) return 0;
    return Math.round(((history.weekBefore.taken + totalTaken) / scheduled) * 100);
  }, [history.weekBefore, totalTaken, doses.length]);

  const allDone = doses.length > 0 && !next;

  return (
    <LightBackground>
      <ScrollToTop target={scrollRef} />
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

          <TzBanner />

          {/* Nothing below renders until the first load lands, so the empty
              state can't flash on launch. */}
          {!loaded ? null : loadError ? (
            <Animated.View entering={rise}>
              <LoadError title="Couldn't load today's doses" onRetry={onPullRefresh} retrying={refreshing} />
            </Animated.View>
          ) : doses.length === 0 && prn.length === 0 ? (
            <Animated.View entering={rise}>
              <EmptyState
                copy={copy}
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
              {doses.length === 0 ? null : next ? (
                <Animated.View key={next.key} entering={FadeIn.duration(260)}>
                  <NextDoseCard
                    name={next.med.name}
                    dose={next.med.dose}
                    time={next.timeLabel}
                    overdue={next.timeHHmm < nowHHmm}
                    gentle={next.med.kind === "supplement"}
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
                // Medications lead each time of day; supplements follow.
                if (mixed) items.sort((a, b) => (a.med.kind === b.med.kind ? 0 : a.med.kind === "medication" ? -1 : 1));
                const openSupps = items.filter((d) => d.med.kind === "supplement" && !d.taken);
                return (
                  <View key={g}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <SectionLabel
                        leftIcon={<Icon name={bucketIcon(g)} size={14} color={color.gray} strokeWidth={1.75} />}
                        style={{ paddingTop: 24 }}
                      >
                        {g}
                      </SectionLabel>
                      {openSupps.length > 1 ? (
                        <Pressable
                          onPress={() => onMarkAll(openSupps)}
                          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                          accessibilityRole="button"
                          accessibilityLabel={`Mark all ${openSupps.length} ${g.toLowerCase()} supplements taken`}
                          style={styles.markAll}
                        >
                          <Icon name="Check" size={12} color={color.honey} strokeWidth={2.4} />
                          <Text style={styles.markAllText}>Mark all {openSupps.length}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <View style={[styles.card, { paddingHorizontal: 16 }]}>
                      {items.map((d, i) => (
                        <MedRow
                          key={d.key}
                          name={d.med.name}
                          timeLabel={d.timeLabel}
                          dose={d.med.dose}
                          taken={d.taken}
                          takenAtISO={d.takenAtISO}
                          late={isLate(d)}
                          first={i === 0}
                          kind={mixed ? d.med.kind : undefined}
                          extra={(() => {
                            const c = courseProgress(d.med);
                            return c ? `Day ${c.day} of ${c.total}` : undefined;
                          })()}
                          onToggle={() => onToggle(d)}
                          onOpen={() => router.push(`/(app)/medication/${d.med.id}` as never)}
                        />
                      ))}
                    </View>
                  </View>
                );
              })}

              {prn.length > 0 ? (
                <View>
                  <SectionLabel
                    leftIcon={<Icon name="Plus" size={14} color={color.gray} strokeWidth={1.75} />}
                    style={{ paddingTop: 24 }}
                  >
                    As needed
                  </SectionLabel>
                  <View style={[styles.card, { paddingHorizontal: 16 }]}>
                    {prn.map(({ med, logged }, i) => (
                      <View key={med.id} style={[styles.prnRow, i > 0 && styles.prnDivider]}>
                        <Pressable
                          onPress={() => router.push(`/(app)/medication/${med.id}` as never)}
                          accessibilityRole="button"
                          accessibilityLabel={`${med.name}${med.kind === "supplement" ? ", supplement" : ""}, as needed, ${
                            logged.length
                              ? `logged at ${logged.map(formatHHmmTo12h).join(", ")}`
                              : `${med.dose ? `${med.dose}, ` : ""}not taken today`
                          }`}
                          accessibilityHint="Opens details"
                          style={{ flex: 1, gap: 2 }}
                        >
                          <Text style={{ fontFamily: font.medium, fontSize: 16, color: color.ink }} numberOfLines={2}>
                            {med.name}
                          </Text>
                          <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, fontVariant: ["tabular-nums"] }}>
                            {logged.length
                              ? `Logged ${logged.map(formatHHmmTo12h).join(", ")}`
                              : `${med.dose ? `${med.dose} · ` : ""}Not taken today`}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => onLog(med)}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={`Log a dose of ${med.name} now`}
                          style={styles.logBtn}
                        >
                          <Text style={styles.logText}>Log now</Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {doses.length === 0 ? null : (
              <AdherenceStrip
                percent={percent}
                streakDays={streak}
                streakNoun={streakScope === "medications" ? "medication" : undefined}
                weekStates={weekStates}
                todayIdx={history.todayIdx}
                onPress={() => router.push("/(app)/calendar" as never)}
              />
              )}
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
  copy,
  hasMeds,
  onAdd,
  onScan,
  onOpenMeds,
}: {
  copy: ReturnType<typeof focusCopy>;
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
          None of your {copy.itemNoun}s are scheduled for today.
        </Text>
        <Button variant="ghost" onPress={onOpenMeds} style={{ marginTop: 24, minWidth: 240 }} fullWidth={false}>
          {`See your ${copy.itemNoun}s`}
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
        {copy.emptyTitle}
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
        {copy.emptyBody}
      </Text>
      <Button
        onPress={onAdd}
        leftIcon={<Icon name="Plus" size={18} color={color.onAccent} />}
        style={{ marginTop: 24, minWidth: 240 }}
        fullWidth={false}
      >
        {copy.addCta}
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
  markAll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: color.honeyPale,
  },
  markAllText: { fontFamily: font.medium, fontSize: 12, color: color.honey },
  prnRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  prnDivider: { borderTopWidth: 1, borderTopColor: "rgba(0,0,0,0.06)" },
  logBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.accent,
  },
  logText: { fontFamily: font.medium, fontSize: 13, color: color.accent },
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
