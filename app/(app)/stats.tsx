// Streak & stats: the current and best streak, adherence over a chosen range,
// and which item is slipping. Same day rules as Home and the calendar. When
// someone tracks both kinds, the streak and range numbers follow medications
// only and supplements get their own gentler card, so a skipped supplement
// never lowers a medication number.
import dayjs, { type Dayjs } from "dayjs";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth-context";
import { useStore } from "../../lib/store";
import { indexTaken, type Medication, type TakenIndex, toMedication } from "../../lib/api/medications";
import type { RawAdherence } from "../../lib/store/types";
import {
  type Bar,
  buildDayStats,
  computeStreaks,
  type DayStat,
  lastDays,
  medStats,
  type StatsRange,
  statsWindow,
  summarize,
  toBars,
} from "../../lib/api/stats";
import { LoadError } from "../../src/components/feature/LoadError";
import { buildStats } from "../../src/components/feature/stats/compute";
import {
  AsNeededList,
  CourseList,
  StatsSection,
  SupplementCard,
} from "../../src/components/feature/stats/StatsSections";
import { useToast } from "../../src/components/feature/Toast";
import { LightBackground } from "../../src/components/layout/LightBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { useFocusPref } from "../../src/hooks/useFocusPref";
import { Button } from "../../src/components/primitives/Button";
import { Icon } from "../../src/components/primitives/Icon";
import { SectionLabel } from "../../src/components/primitives/SectionLabel";
import { Segmented } from "../../src/components/primitives/Segmented";
import { Skeleton } from "../../src/components/primitives/Skeleton";
import { Tappable } from "../../src/components/primitives/Tappable";
import { pressScale } from "../../src/theme/motion";
import { color, font, radius, shadow, track } from "../../src/theme/tokens";
import { haptic } from "../../src/utils/haptics";
import { focusCopy } from "../../src/utils/item-kind";
import { daysText, streakText } from "../../src/utils/time";

const RANGES: { value: `${StatsRange}`; label: string }[] = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
];

const CHART_HEIGHT = 96;
// A bar with doses due but none taken still shows as a stub, so it reads as
// "missed" rather than as a gap with nothing due.
const STUB = 4;

const rise = FadeInDown.duration(320).withInitialValues({ transform: [{ translateY: 8 }] });

type Loaded = {
  meds: Medication[];
  records: RawAdherence[];
  index: TakenIndex;
  from: Dayjs;
  capped: boolean;
  today: Dayjs;
  nowHHmm: string;
};

export default function StatsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const store = useStore();
  const toast = useToast();
  const copy = focusCopy(useFocusPref());
  const [data, setData] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [range, setRange] = useState<StatsRange>(7);
  const [selected, setSelected] = useState<string | null>(null);
  const hasData = useRef(false);

  const load = useCallback(async () => {
    if (!user) return false;
    try {
      const today = dayjs().startOf("day");
      // Asked for alongside the items, to save a round trip. Where stats start
      // depends on the items, so this takes the widest window (the one for no
      // items) and the days before the start are dropped below.
      const widest = store.adherence.listForWindow(
        statsWindow([], today).from.format("YYYY-MM-DD"),
        today.format("YYYY-MM-DD")
      );
      // Not awaited when there are no items, so a failure then is ignored.
      widest.catch(() => {});
      const docs = await store.meds.list();
      const meds = docs.map((d) => toMedication(d, false));
      const { from, capped } = statsWindow(meds, today);
      const fromYMD = from.format("YYYY-MM-DD");
      const records = meds.length ? (await widest).filter((r) => r.date >= fromYMD) : [];
      setData({ meds, records, index: indexTaken(records), from, capped, today, nowHHmm: dayjs().format("HH:mm") });
      hasData.current = true;
      setLoadError(false);
      return true;
    } catch (e) {
      if (__DEV__) console.warn("[stats] load failed", e);
      if (!hasData.current) setLoadError(true);
      return false;
    }
  }, [user, store]);

  // Refetch on focus: a dose checked on Home should show up here right away.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onPullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const ok = await load();
      if (!ok && hasData.current) toast("error", "Couldn't refresh. Showing what was last loaded.");
    } finally {
      setRefreshing(false);
    }
  }, [load, toast]);

  // Scheduled items only; as-needed ones have their own section.
  const scheduled = useMemo(() => (data ? data.meds.filter((m) => !m.asNeeded) : []), [data]);
  const mixed = scheduled.some((m) => m.kind === "medication") && scheduled.some((m) => m.kind === "supplement");
  // What the streak and range numbers count.
  const streakMeds = useMemo(
    () => (mixed ? scheduled.filter((m) => m.kind === "medication") : scheduled),
    [scheduled, mixed]
  );
  const days = useMemo(
    () => (data ? buildDayStats(streakMeds, data.index, data.from, data.today, data.nowHHmm) : []),
    [data, streakMeds]
  );
  const streaks = useMemo(() => computeStreaks(days), [days]);
  const inRange = useMemo(() => lastDays(days, range), [days, range]);
  const summary = useMemo(() => summarize(inRange), [inRange]);
  const bars = useMemo(() => toBars(inRange, range), [inRange, range]);
  const perMed = useMemo(
    () =>
      data && inRange.length
        ? medStats(scheduled, data.index, inRange[0].date, data.today, data.nowHHmm)
        : [],
    [data, scheduled, inRange]
  );
  // Supplement consistency, courses and as-needed logs.
  const extra = useMemo(() => (data ? buildStats(data.meds, data.records) : null), [data]);

  const onRange = (next: `${StatsRange}`) => {
    setRange(Number(next) as StatsRange);
    setSelected(null);
  };

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            data ? (
              <RefreshControl refreshing={refreshing} onRefresh={onPullRefresh} tintColor={color.teal} />
            ) : undefined
          }
        >
          <NavHeader title="Streak & stats" onBack={() => router.back()} />

          {loadError ? (
            <LoadError
              title="Couldn't load your stats"
              retrying={refreshing}
              onRetry={onPullRefresh}
            />
          ) : !data ? (
            <StatsSkeleton />
          ) : data.meds.length === 0 ? (
            <Animated.View entering={rise}>
              <EmptyState addLabel={copy.addCta} onAdd={() => router.push("/quick-add" as never)} />
            </Animated.View>
          ) : (
            <Animated.View entering={rise}>
              {mixed ? <SectionLabel style={{ paddingTop: 8, alignSelf: "center" }}>Medications</SectionLabel> : null}
              <StreakHero
                current={streaks.current}
                best={streaks.best}
                todayOutcome={streaks.todayOutcome}
                capped={data.capped}
              />

              <View style={{ marginTop: 28 }}>
                <Segmented options={RANGES} value={`${range}`} onChange={onRange} />
              </View>

              <View style={[styles.card, { marginTop: 14 }]}>
                <Animated.View key={range} entering={FadeIn.duration(200)}>
                  <RangeHeadline percent={summary.percent} />
                  <Chart
                    bars={bars}
                    range={range}
                    selected={selected}
                    onSelect={(key) => {
                      haptic.selection();
                      setSelected((s) => (s === key ? null : key));
                    }}
                  />
                  <BarCaption bar={bars.find((b) => b.key === selected) ?? null} range={range} />
                </Animated.View>

                <View style={styles.statRow}>
                  <Stat
                    value={`${summary.daysOnTrack}`}
                    of={summary.daysDue}
                    label={summary.daysDue === 1 ? "day on track" : "days on track"}
                  />
                  <View style={styles.statDivider} />
                  <Stat value={`${summary.taken}`} label={summary.taken === 1 ? "dose taken" : "doses taken"} />
                  <View style={styles.statDivider} />
                  <Stat
                    value={`${summary.scheduled - summary.taken}`}
                    label={summary.scheduled - summary.taken === 1 ? "dose missed" : "doses missed"}
                  />
                </View>
              </View>

              {mixed && extra?.supplements ? (
                <StatsSection icon="Leaf" title="Supplements">
                  <SupplementCard stats={extra.supplements} />
                </StatsSection>
              ) : null}

              {perMed.length ? (
              <>
              <SectionLabel style={{ paddingTop: 28 }}>{mixed ? "By item" : `By ${copy.itemNoun}`}</SectionLabel>
              <View style={[styles.card, { paddingVertical: 4 }]}>
                {perMed.map((m, i) => (
                  <MedStatRow
                    key={m.med.id}
                    name={m.med.name}
                    detail={[m.med.dose, m.med.freq].filter(Boolean).join(" · ")}
                    taken={m.taken}
                    scheduled={m.scheduled}
                    percent={m.percent}
                    first={i === 0}
                    onPress={() => router.push(`/(app)/medication/${m.med.id}` as never)}
                  />
                ))}
              </View>
              </>
              ) : null}

              {extra?.courses.length ? (
                <StatsSection icon="Calendar" title="Courses">
                  <CourseList courses={extra.courses} />
                </StatsSection>
              ) : null}

              {extra?.asNeeded.length ? (
                <StatsSection icon="Plus" title="As needed">
                  <AsNeededList items={extra.asNeeded} />
                </StatsSection>
              ) : null}

              <Text style={styles.footnote}>
                A day counts toward your streak once every dose due that day is marked taken. Days with nothing due
                don&apos;t break it. Today only counts doses that are already due.
                {mixed ? " The streak counts medications only; supplements are tracked on their own." : ""} Stats
                cover the items you have now.
              </Text>

              <Button
                variant="ghost"
                onPress={() => router.push("/(app)/calendar" as never)}
                leftIcon={<Icon name="Calendar" size={18} color={color.accent} />}
                style={{ marginTop: 20 }}
              >
                Open adherence calendar
              </Button>
            </Animated.View>
          )}
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

function StreakHero({
  current,
  best,
  todayOutcome,
  capped,
}: {
  current: number;
  best: number;
  todayOutcome: DayStat["outcome"];
  capped: boolean;
}) {
  const status =
    todayOutcome === "taken"
      ? "Today's doses are all taken."
      : todayOutcome === "none"
        ? current > 0
          ? "Nothing due today. Your streak carries over."
          : "Nothing due today."
        : current > 0
          ? `Take today's doses to reach ${daysText(current + 1)}.`
          : "Take all of today's doses to start a streak.";
  // Only worth showing when it says something the big number doesn't.
  const bestText =
    best > current ? `Best streak${capped ? " this past year" : ""}: ${daysText(best)}` : null;

  return (
    <View
      accessible
      accessibilityLabel={`${streakText(current)}. ${status}${bestText ? ` ${bestText}.` : ""}`}
      style={{ alignItems: "center", paddingTop: 12 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Icon name="Flame" size={34} color={current > 0 ? color.teal : color.placeholder} strokeWidth={1.75} />
        <Text
          maxFontSizeMultiplier={1.3}
          style={{
            fontFamily: font.serif,
            fontSize: 84,
            lineHeight: 88,
            letterSpacing: track(84),
            color: color.ink,
            fontVariant: ["tabular-nums"],
          }}
        >
          {current}
        </Text>
      </View>
      <Text style={{ fontFamily: font.medium, fontSize: 15, color: color.textSecondary, marginTop: 2 }}>
        day streak
      </Text>
      <Text
        style={{
          fontFamily: font.regular,
          fontSize: 15,
          lineHeight: 22,
          color: color.gray,
          textAlign: "center",
          marginTop: 10,
          maxWidth: 300,
        }}
      >
        {status}
      </Text>
      {bestText ? (
        <View style={styles.bestPill}>
          <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.accent, fontVariant: ["tabular-nums"] }}>
            {bestText}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function RangeHeadline({ percent }: { percent: number | null }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
      {percent === null ? (
        <Text style={{ fontFamily: font.regular, fontSize: 15, color: color.gray }}>No doses due yet</Text>
      ) : (
        <>
          <Text
            style={{
              fontFamily: font.serif,
              fontSize: 34,
              lineHeight: 38,
              letterSpacing: track(34),
              color: color.forest,
              fontVariant: ["tabular-nums"],
            }}
          >
            {percent}%
          </Text>
          <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }}>of doses taken</Text>
        </>
      )}
    </View>
  );
}

function barLabel(bar: Bar, range: StatsRange): string {
  if (range === 90) return `Week of ${bar.start.format("MMM D")}`;
  return bar.current ? "Today" : bar.start.format("dddd, MMM D");
}

function barValue(bar: Bar): string {
  if (!bar.scheduled) return "nothing due";
  return `${bar.taken} of ${bar.scheduled} ${bar.scheduled === 1 ? "dose" : "doses"} taken`;
}

function Chart({
  bars,
  range,
  selected,
  onSelect,
}: {
  bars: Bar[];
  range: StatsRange;
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  const gap = range === 30 ? 3 : range === 90 ? 5 : 10;
  const first = bars[0];
  const last = bars[bars.length - 1];
  return (
    <View style={{ marginTop: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", height: CHART_HEIGHT, gap }}>
        {bars.map((bar) => {
          const ratio = bar.scheduled ? bar.taken / bar.scheduled : 0;
          const h = bar.scheduled ? Math.max(STUB, Math.round(ratio * CHART_HEIGHT)) : 0;
          const fill =
            !bar.scheduled || bar.taken === 0
              ? "rgba(0,0,0,0.12)"
              : ratio >= 1
                ? color.teal
                : color.sage;
          const dim = selected !== null && selected !== bar.key;
          return (
            <Pressable
              key={bar.key}
              onPress={() => onSelect(bar.key)}
              hitSlop={{ top: 8, bottom: 8, left: gap / 2, right: gap / 2 }}
              accessibilityRole="button"
              accessibilityState={{ selected: selected === bar.key }}
              accessibilityLabel={`${barLabel(bar, range)}: ${barValue(bar)}`}
              style={{ flex: 1, height: "100%", justifyContent: "flex-end" }}
            >
              {/* Faint track behind each bar, so short and empty days still
                  line up as a row of slots. */}
              <View style={[StyleSheet.absoluteFill, { borderRadius: 4, backgroundColor: "rgba(0,0,0,0.03)" }]} />
              <View
                style={{
                  height: h,
                  borderRadius: 4,
                  backgroundColor: fill,
                  opacity: dim ? 0.35 : 1,
                  borderWidth: bar.current && ratio < 1 && bar.scheduled ? 1.5 : 0,
                  borderColor: color.teal,
                }}
              />
            </Pressable>
          );
        })}
      </View>

      {range === 7 ? (
        <View style={{ flexDirection: "row", gap, marginTop: 8 }}>
          {bars.map((bar) => (
            <Text
              key={bar.key}
              style={{
                flex: 1,
                textAlign: "center",
                fontFamily: bar.current ? font.medium : font.regular,
                fontSize: 12,
                color: bar.current ? color.accent : color.gray,
              }}
            >
              {bar.start.format("dd").charAt(0)}
            </Text>
          ))}
        </View>
      ) : first && last ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
          <Text style={styles.axis}>{first.start.format("MMM D")}</Text>
          <Text style={[styles.axis, { color: color.accent, fontFamily: font.medium }]}>
            {range === 90 ? "This week" : "Today"}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function BarCaption({ bar, range }: { bar: Bar | null; range: StatsRange }) {
  return (
    <Text
      accessibilityLiveRegion="polite"
      style={{ fontFamily: font.regular, fontSize: 13, color: bar ? color.textSecondary : color.gray, marginTop: 12 }}
    >
      {bar ? `${barLabel(bar, range)}: ${barValue(bar)}` : `Tap a bar to see that ${range === 90 ? "week" : "day"}.`}
    </Text>
  );
}

function Stat({ value, of, label }: { value: string; of?: number; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }} accessible accessibilityLabel={`${value}${of !== undefined ? ` of ${of}` : ""} ${label}`}>
      <Text style={{ fontFamily: font.serif, fontSize: 26, lineHeight: 30, letterSpacing: track(26), color: color.ink, fontVariant: ["tabular-nums"] }}>
        {value}
        {of !== undefined ? (
          <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.gray }}>{` / ${of}`}</Text>
        ) : null}
      </Text>
      <Text style={{ fontFamily: font.regular, fontSize: 12, color: color.gray, marginTop: 2, textAlign: "center" }}>
        {label}
      </Text>
    </View>
  );
}

function MedStatRow({
  name,
  detail,
  taken,
  scheduled,
  percent,
  first,
  onPress,
}: {
  name: string;
  detail: string;
  taken: number;
  scheduled: number;
  percent: number | null;
  first: boolean;
  onPress: () => void;
}) {
  const summary = scheduled ? `${taken} of ${scheduled} doses` : "Nothing due in this range";
  return (
    <Tappable
      scaleTo={pressScale.card}
      onPress={onPress}
      accessibilityLabel={`${name}, ${detail}. ${percent === null ? summary : `${percent}% taken, ${summary}`}`}
      accessibilityHint="Opens this medication"
      style={{ paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: "rgba(0,0,0,0.06)" }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontFamily: font.medium, fontSize: 16, color: color.ink }}>
            {name}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginTop: 2 }}>
            {summary}
          </Text>
        </View>
        {percent !== null ? (
          <Text style={{ fontFamily: font.medium, fontSize: 16, color: color.ink, fontVariant: ["tabular-nums"] }}>
            {percent}%
          </Text>
        ) : null}
        <Icon name="ChevronRight" size={18} color="#C9C8C2" />
      </View>
      {percent !== null ? (
        <View style={styles.meter}>
          <View
            style={{
              width: `${percent}%`,
              height: "100%",
              borderRadius: 3,
              backgroundColor: percent >= 100 ? color.teal : color.sage,
            }}
          />
        </View>
      ) : null}
    </Tappable>
  );
}

function EmptyState({ addLabel, onAdd }: { addLabel: string; onAdd: () => void }) {
  return (
    <View style={{ alignItems: "center", paddingTop: 48, paddingHorizontal: 16 }}>
      <Icon name="Flame" size={30} color={color.teal} strokeWidth={1.75} />
      <Text
        accessibilityRole="header"
        style={{
          fontFamily: font.serif,
          fontSize: 30,
          lineHeight: 34,
          letterSpacing: track(30),
          color: color.ink,
          textAlign: "center",
          marginTop: 16,
        }}
      >
        No stats yet
      </Text>
      <Text
        style={{
          fontFamily: font.regular,
          fontSize: 15,
          lineHeight: 22,
          color: color.textSecondary,
          textAlign: "center",
          marginTop: 12,
          maxWidth: 290,
        }}
      >
        Add something to track and mark doses as you take them. Your streak and stats build from there.
      </Text>
      <Button
        onPress={onAdd}
        leftIcon={<Icon name="Plus" size={18} color={color.onAccent} />}
        style={{ marginTop: 24, minWidth: 240 }}
        fullWidth={false}
      >
        {addLabel}
      </Button>
    </View>
  );
}

function StatsSkeleton() {
  return (
    <View style={{ alignItems: "center", paddingTop: 12, gap: 12 }}>
      <Skeleton width={140} height={88} radius={16} />
      <Skeleton width={200} height={16} radius={8} />
      <Skeleton height={40} radius={12} style={{ marginTop: 24 }} />
      <Skeleton height={230} radius={radius.card} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.hairline,
    padding: 18,
    ...shadow.card,
  },
  statRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.06)",
  },
  statDivider: {
    width: 1,
    alignSelf: "stretch",
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  bestPill: {
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: color.pale,
  },
  axis: {
    fontFamily: font.regular,
    fontSize: 12,
    color: color.gray,
  },
  meter: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(0,0,0,0.06)",
    marginTop: 10,
    overflow: "hidden",
  },
  footnote: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 19,
    color: color.gray,
    marginTop: 20,
    paddingHorizontal: 4,
  },
});
