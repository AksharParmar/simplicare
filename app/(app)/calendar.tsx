// Schedule calendar (agenda / grid / hybrid views).
import dayjs, { type Dayjs } from "dayjs";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth-context";
import { useStore } from "../../lib/store";
import { LightBackground } from "../../src/components/layout/LightBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { GlassCard } from "../../src/components/primitives/GlassCard";
import { Icon } from "../../src/components/primitives/Icon";
import { SectionLabel } from "../../src/components/primitives/SectionLabel";
import { color, font } from "../../src/theme/tokens";

type DayCell = {
  date: Dayjs;
  inMonth: boolean;
  state: "taken" | "missed" | "today" | "upcoming" | "none";
};

const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

function buildGrid(month: Dayjs, takenSet: Set<string>): DayCell[] {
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
    const ymd = d.format("YYYY-MM-DD");
    const taken = takenSet.has(ymd);
    let state: DayCell["state"];
    if (!inMonth) state = "none";
    else if (isToday) state = "today";
    else if (isFuture) state = "upcoming";
    else if (taken) state = "taken";
    else state = "missed";
    cells.push({ date: d, inMonth, state });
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

function Cell({ cell, isLast }: { cell: DayCell; isLast: boolean }) {
  const s = cell.state;
  const bg =
    s === "taken" ? color.teal : s === "missed" ? "rgba(0,0,0,0.07)" : "transparent";
  const borderWidth = s === "today" ? 2 : s === "upcoming" ? 1.5 : 0;
  const borderStyle: "solid" | "dashed" = s === "upcoming" ? "dashed" : "solid";
  const borderColor = s === "today" ? color.teal : "rgba(0,0,0,0.18)";

  return (
    <View style={{ flex: 1, alignItems: "center", paddingVertical: 6 }}>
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
          fontFamily: font.regular,
          fontSize: 11,
          color: s === "today" ? color.teal : color.gray,
          marginTop: 4,
        }}
      >
        {cell.date.date()}
      </Text>
    </View>
  );
}

function LegendItem({ swatch, label }: { swatch: React.ReactNode; label: string }) {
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
  const [month, setMonth] = useState<Dayjs>(dayjs().startOf("month"));
  const [loading, setLoading] = useState(false);
  const [takenSet, setTakenSet] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const from = month.startOf("month").startOf("week").format("YYYY-MM-DD");
      const to = month.endOf("month").endOf("week").format("YYYY-MM-DD");
      const docs = await store.adherence.listForWindow(from, to);
      const set = new Set<string>();
      docs.forEach((d) => { if (d.taken) set.add(d.date); });
      setTakenSet(set);
    } finally {
      setLoading(false);
    }
  }, [user, store, month]);

  useEffect(() => { load(); }, [load]);

  const grid = useMemo(() => buildGrid(month, takenSet), [month, takenSet]);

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
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 130 }}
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
            <Pressable
              onPress={() => setMonth((m) => m.subtract(1, "month"))}
              hitSlop={8}
              style={styles.navBtn}
            >
              <Icon name="ChevronLeft" size={22} color={color.ink} />
            </Pressable>
            <Text style={{ fontFamily: font.serif, fontSize: 26, color: color.ink }}>
              {month.format("MMMM YYYY")}
            </Text>
            <Pressable
              onPress={() => setMonth((m) => m.add(1, "month"))}
              hitSlop={8}
              style={styles.navBtn}
            >
              <Icon name="ChevronRight" size={22} color={color.ink} />
            </Pressable>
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
                    fontSize: 11,
                    color: color.gray,
                    letterSpacing: 1,
                  }}
                >
                  {d}
                </Text>
              ))}
            </View>

            {loading ? (
              <View style={{ paddingVertical: 32, alignItems: "center" }}>
                <ActivityIndicator color={color.teal} />
              </View>
            ) : (
              weeks.map((wk, wi) => (
                <View key={wi} style={{ flexDirection: "row" }}>
                  {wk.map((cell, ci) => (
                    <Cell key={ci} cell={cell} isLast={ci === wk.length - 1} />
                  ))}
                </View>
              ))
            )}
          </GlassCard>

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
            </View>
          </View>

          <View style={{ marginTop: 18 }}>
            <SectionLabel style={{ paddingTop: 0 }}>Summary</SectionLabel>
            <View style={styles.summary}>
              <Text style={{ fontFamily: font.serif, fontSize: 28, color: color.forest }}>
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
