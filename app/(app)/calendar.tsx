// Schedule calendar (agenda / grid / hybrid views).
import dayjs, { type Dayjs } from "dayjs";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInLeft, FadeInRight } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth-context";
import { cancelFollowUp } from "../../lib/notifications";
import { type PastDose, pastDoses, writesFor } from "../../lib/past-day";
import { useStore } from "../../lib/store";
import type { RawAdherence } from "../../lib/store/types";
import {
  expandDosesForDate,
  indexTaken,
  type Medication,
  outcomeOf,
  type TakenIndex,
  tallyDay,
  toMedication,
} from "../../lib/api/medications";
import { LightBackground } from "../../src/components/layout/LightBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { MedRow } from "../../src/components/feature/MedRow";
import { SwipePager } from "../../src/components/feature/SwipePager";
import { useToast } from "../../src/components/feature/Toast";
import { GlassCard } from "../../src/components/primitives/GlassCard";
import { Icon } from "../../src/components/primitives/Icon";
import { SectionLabel } from "../../src/components/primitives/SectionLabel";
import { Skeleton } from "../../src/components/primitives/Skeleton";
import { usePressScale } from "../../src/hooks/usePressScale";
import { pressScale } from "../../src/theme/motion";
import { color, font, track } from "../../src/theme/tokens";
import { haptic } from "../../src/utils/haptics";

type DayCell = {
  date: Dayjs;
  inMonth: boolean;
  isToday: boolean;
  // "none" = nothing scheduled (before any med existed, an interval off day,
  // or outside this month): neither taken nor missed.
  state: "taken" | "missed" | "today" | "upcoming" | "none";
  // A day that's over and had doses, so it can be opened and corrected.
  // Today is checked off on Home.
  canOpen: boolean;
};

const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

const STATE_WORDS: Record<DayCell["state"], string> = {
  taken: "all doses taken",
  missed: "missed",
  today: "today",
  upcoming: "upcoming",
  none: "nothing scheduled",
};

// A past day is taken only if every dose scheduled that day was taken (see
// `tallyDay`). Today counts as taken once it's complete, and otherwise stays
// "today" while doses are pending.
function buildGrid(month: Dayjs, meds: Medication[], index: TakenIndex): DayCell[] {
  const startOfMonth = month.startOf("month");
  const endOfMonth = month.endOf("month");
  const gridStart = startOfMonth.startOf("week");
  const today = dayjs().startOf("day");
  const cells: DayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = gridStart.add(i, "day");
    const inMonth = d.month() === month.month();
    const isToday = d.isSame(today, "day");
    const isFuture = d.isAfter(today, "day");
    let state: DayCell["state"];
    if (!inMonth) state = "none";
    else if (isFuture) state = "upcoming";
    else {
      const outcome = outcomeOf(tallyDay(meds, d, index));
      if (isToday) state = outcome === "taken" ? "taken" : "today";
      else state = outcome;
    }
    const canOpen = !isToday && !isFuture && expandDosesForDate(meds, d).length > 0;
    cells.push({ date: d, inMonth, isToday, state, canOpen });
    if (i >= 27 && d.isAfter(endOfMonth)) {
      const wkStart = Math.floor((cells.length - 1) / 7) * 7;
      const wk = cells.slice(wkStart);
      if (wk.every((c) => !c.inMonth)) {
        cells.length = wkStart;
        break;
      }
    }
  }
  return cells;
}

function Cell({ cell, selected, onOpen }: { cell: DayCell; selected: boolean; onOpen: () => void }) {
  const s = cell.state;
  // In-month days with nothing scheduled get a faint ring so the grid keeps
  // its rhythm without reading as missed.
  const faint = s === "none" && cell.inMonth;
  const bg =
    s === "taken" ? color.teal : s === "missed" ? "rgba(0,0,0,0.07)" : "transparent";
  const borderWidth = s === "today" ? 2 : s === "upcoming" ? 1.5 : faint ? 1 : 0;
  const borderStyle: "solid" | "dashed" = s === "upcoming" ? "dashed" : "solid";
  const borderColor = s === "today" ? color.teal : faint ? color.hairline : "rgba(0,0,0,0.18)";

  return (
    <Pressable
      onPress={onOpen}
      disabled={!cell.canOpen}
      style={{
        flex: 1,
        alignItems: "center",
        paddingVertical: 6,
        borderRadius: 14,
        backgroundColor: selected ? color.pale : "transparent",
      }}
      accessible={cell.inMonth || cell.canOpen}
      accessibilityRole={cell.canOpen ? "button" : undefined}
      accessibilityState={cell.canOpen ? { selected } : undefined}
      accessibilityHint={cell.canOpen ? "Shows this day's doses so you can correct them" : undefined}
      accessibilityLabel={`${cell.date.format("dddd, MMMM D")}${cell.isToday && s !== "today" ? ", today" : ""}${cell.inMonth ? `: ${STATE_WORDS[s]}` : ""}`}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: bg,
          borderWidth,
          borderColor,
          borderStyle,
          alignItems: "center",
          justifyContent: "center",
          opacity: cell.inMonth ? 1 : 0.25,
        }}
      >
        {s === "taken" ? <Icon name="Check" size={14} color="#fff" strokeWidth={2.6} /> : null}
        {s === "today" ? (
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color.teal }} />
        ) : null}
      </View>
      <Text
        style={{
          fontFamily: cell.isToday ? font.medium : font.regular,
          fontSize: 12,
          color: cell.isToday ? color.accent : color.gray,
          marginTop: 4,
        }}
      >
        {cell.date.date()}
      </Text>
    </Pressable>
  );
}

function NavButton({ onPress, children, label }: { onPress: () => void; children: ReactNode; label: string }) {
  const press = usePressScale(pressScale.icon);
  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={() => {
          haptic.selection();
          onPress();
        }}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={styles.navBtn}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

function LegendItem({ swatch, label }: { swatch: ReactNode; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {swatch}
      <Text style={{ fontFamily: font.regular, fontSize: 12, color: color.gray }}>{label}</Text>
    </View>
  );
}

export default function CalendarScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const store = useStore();
  const insets = useSafeAreaInsets();
  const [month, setMonth] = useState<Dayjs>(dayjs().startOf("month"));
  // Which way the last step went, so the next grid slides in from that side.
  const [dir, setDir] = useState<1 | -1>(1);
  // The month whose data is on screen. It lags `month` while a fetch is in
  // flight, so the previous grid stays visible (dimmed) instead of collapsing
  // to a spinner, then the new one slides in.
  const [shown, setShown] = useState<{ month: Dayjs; meds: Medication[]; records: RawAdherence[] } | null>(
    null
  );
  const latest = useRef(0);
  // The past day opened below the grid (YYYY-MM-DD).
  const [openDay, setOpenDay] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    if (!user) return;
    const req = ++latest.current;
    const from = month.startOf("month").startOf("week").format("YYYY-MM-DD");
    const to = month.endOf("month").endOf("week").format("YYYY-MM-DD");
    // Meds are needed too: what was scheduled each day decides taken vs missed.
    Promise.all([store.meds.list(), store.adherence.listForWindow(from, to)])
      .then(([docs, records]) => {
        // Ignore a slower, older month resolving after a newer one.
        if (req !== latest.current) return;
        setShown({
          month,
          meds: docs.map((d) => toMedication(d, false)),
          records,
        });
      })
      .catch(() => {
        // Keep whatever is on screen; stepping months retries.
      });
  }, [user, store, month]);

  const step = (by: 1 | -1) => {
    setDir(by);
    setOpenDay(null);
    setMonth((m) => m.add(by, "month"));
  };

  const loading = !shown || !shown.month.isSame(month, "month");
  const shownMonth = shown?.month ?? month;
  const index = useMemo(() => indexTaken(shown?.records ?? []), [shown]);
  const grid = useMemo(
    () => buildGrid(shownMonth, shown?.meds ?? [], index),
    [shownMonth, shown, index]
  );
  const openDoses = useMemo(
    () => (openDay && shown ? pastDoses(expandDosesForDate(shown.meds, dayjs(openDay)), index.get(openDay)) : []),
    [openDay, shown, index]
  );

  // Meds with a save on its way. One change can write several records, so a
  // second tap on the same med waits for the first to finish.
  const saving = useRef(new Set<string>());

  const correct = async (dose: PastDose) => {
    if (!openDay || saving.current.has(dose.med.id)) return;
    const date = openDay;
    const medId = dose.med.id;
    const writes = writesFor(dose, openDoses, index.get(date));
    const isThisDay = (r: RawAdherence) => r.medId === medId && r.date === date;
    const before = (shown?.records ?? []).filter(isThisDay);
    const after = before.filter((r) => !writes.some((w) => w.time === (r.time ?? undefined)));
    const show = (own: RawAdherence[]) =>
      setShown((s) => s && { ...s, records: [...s.records.filter((r) => !isThisDay(r)), ...own] });

    saving.current.add(medId);
    show([...after, ...writes.map((w) => ({ medId, date, ...w }))]);
    try {
      for (const w of writes) await store.adherence.setTaken({ medId, date, ...w });
      // Just after midnight, last night's "still due" nudge can still be waiting.
      if (!dose.taken) await cancelFollowUp(medId, date, dose.timeHHmm);
    } catch {
      show(before);
      toast("error", `Couldn't save ${dose.med.name}. Check your connection and try again.`);
    } finally {
      saving.current.delete(medId);
    }
  };

  const weeks: DayCell[][] = useMemo(() => {
    const out: DayCell[][] = [];
    for (let i = 0; i < grid.length; i += 7) out.push(grid.slice(i, i + 7));
    return out;
  }, [grid]);

  const takenThisMonth = useMemo(
    () =>
      grid.filter(
        (c) => c.inMonth && c.state === "taken"
      ).length,
    [grid]
  );

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingTop: 8,
            paddingBottom: insets.bottom + 32,
          }}
          showsVerticalScrollIndicator={false}
        >
          <NavHeader title="Adherence" onBack={() => router.back()} />

          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              marginTop: 8,
            }}
          >
            <NavButton onPress={() => step(-1)} label="Previous month">
              <Icon name="ChevronLeft" size={22} color={color.ink} />
            </NavButton>
            <Animated.Text
              key={month.format("YYYY-MM")}
              entering={FadeIn.duration(200)}
              style={{ fontFamily: font.serif, fontSize: 26, letterSpacing: track(26), color: color.ink }}
            >
              {month.format("MMMM YYYY")}
            </Animated.Text>
            <NavButton onPress={() => step(1)} label="Next month">
              <Icon name="ChevronRight" size={22} color={color.ink} />
            </NavButton>
          </View>

          <GlassCard variant="glassLight" style={{ padding: 16, marginTop: 16 }}>
            <View style={{ flexDirection: "row", marginBottom: 4 }}>
              {WEEKDAY_LABELS.map((d, i) => (
                <Text
                  key={i}
                  style={{
                    flex: 1,
                    textAlign: "center",
                    fontFamily: font.medium,
                    fontSize: 12,
                    color: color.gray,
                  }}
                >
                  {d}
                </Text>
              ))}
            </View>

            {!shown ? (
              <Skeleton height={260} radius={16} style={{ marginTop: 8 }} />
            ) : (
              <SwipePager onPage={step}>
                <Animated.View
                  key={shown.month.format("YYYY-MM")}
                  entering={(dir > 0 ? FadeInRight : FadeInLeft).duration(240)}
                >
                  {/* Dim on an inner view: an opacity style on the view that
                      also runs the entering animation would fight it. */}
                  <View style={{ opacity: loading ? 0.45 : 1 }}>
                    {weeks.map((wk, wi) => (
                      <View key={wi} style={{ flexDirection: "row" }}>
                        {wk.map((cell, ci) => (
                          <Cell
                            key={ci}
                            cell={cell}
                            selected={cell.canOpen && cell.date.format("YYYY-MM-DD") === openDay}
                            onOpen={() => {
                              haptic.selection();
                              const ymd = cell.date.format("YYYY-MM-DD");
                              // On the 1st, yesterday is one of the faded days
                              // from last month: open it in its own month.
                              if (!cell.inMonth) step(cell.date.isBefore(shownMonth) ? -1 : 1);
                              setOpenDay((d) => (d === ymd ? null : ymd));
                            }}
                          />
                        ))}
                      </View>
                    ))}
                  </View>
                </Animated.View>
              </SwipePager>
            )}
          </GlassCard>

          {openDay && openDoses.length > 0 ? (
            <Animated.View key={openDay} entering={FadeIn.duration(200)} style={{ marginTop: 18 }}>
              <SectionLabel style={{ paddingTop: 0 }}>{dayjs(openDay).format("dddd, MMM D")}</SectionLabel>
              <View style={[styles.summary, { paddingVertical: 0, paddingHorizontal: 16 }]}>
                {openDoses.map((d, i) => (
                  // No "Taken 8:14 AM" stamp: a correction is saved with the
                  // time it was made, not when the dose was taken.
                  <MedRow
                    key={d.key}
                    name={d.med.name}
                    timeLabel={d.timeLabel}
                    dose={d.med.dose}
                    taken={d.taken}
                    first={i === 0}
                    onToggle={() => correct(d)}
                  />
                ))}
              </View>
            </Animated.View>
          ) : grid.some((c) => c.canOpen) ? (
            <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginTop: 12, paddingHorizontal: 4 }}>
              Forgot to mark a dose? Tap the day to fix it.
            </Text>
          ) : null}

          <View style={{ marginTop: 18, paddingHorizontal: 4 }}>
            <SectionLabel style={{ paddingTop: 0 }}>Legend</SectionLabel>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                rowGap: 10,
                columnGap: 16,
                marginTop: 4,
              }}
            >
              <LegendItem
                swatch={
                  <View
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 8,
                      backgroundColor: color.teal,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon name="Check" size={9} color="#fff" strokeWidth={3} />
                  </View>
                }
                label="Taken"
              />
              <LegendItem
                swatch={
                  <View
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 8,
                      backgroundColor: "rgba(0,0,0,0.07)",
                    }}
                  />
                }
                label="Missed"
              />
              <LegendItem
                swatch={
                  <View
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 8,
                      borderWidth: 1.5,
                      borderColor: "rgba(0,0,0,0.18)",
                      borderStyle: "dashed",
                    }}
                  />
                }
                label="Upcoming"
              />
              <LegendItem
                swatch={
                  <View
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 8,
                      borderWidth: 2,
                      borderColor: color.teal,
                    }}
                  />
                }
                label="Today"
              />
              <LegendItem
                swatch={
                  <View
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: color.hairline,
                    }}
                  />
                }
                label="Nothing due"
              />
            </View>
          </View>

          <View style={{ marginTop: 18 }}>
            <SectionLabel style={{ paddingTop: 0 }}>Summary</SectionLabel>
            <View style={styles.summary}>
              <Text style={{ fontFamily: font.serif, fontSize: 28, letterSpacing: track(28), color: color.forest }}>
                {takenThisMonth}
              </Text>
              <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginTop: 4 }}>
                {takenThisMonth === 1 ? "day on track this month" : "days on track this month"}
              </Text>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

const styles = StyleSheet.create({
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.hairline,
    alignItems: "center",
    justifyContent: "center",
  },
  summary: {
    backgroundColor: color.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: color.hairline,
    padding: 18,
  },
});
