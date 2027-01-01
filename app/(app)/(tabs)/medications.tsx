// Full medication list.
import { replaceEqualDeep } from "@tanstack/react-query";
import dayjs from "dayjs";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  Pressable,
  RefreshControl,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { type PanGestureConfig, ScrollView } from "react-native-gesture-handler";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, {
  Extrapolation,
  FadeIn,
  FadeInDown,
  interpolate,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { SafeAreaView } from "react-native-safe-area-context";
import { courseProgress, type Medication, sortByTime, toMedication } from "../../../lib/api/medications";
import { useAuth } from "../../../lib/auth-context";
import { useStore } from "../../../lib/store";
import { LoadError } from "../../../src/components/feature/LoadError";
import { MedCalendar } from "../../../src/components/feature/MedCalendar";
import { useToast } from "../../../src/components/feature/Toast";
import { LightBackground } from "../../../src/components/layout/LightBackground";
import { ScrollToTop } from "../../../src/components/navigation/ScrollToTop";
import { Button } from "../../../src/components/primitives/Button";
import { Icon } from "../../../src/components/primitives/Icon";
import { Segmented } from "../../../src/components/primitives/Segmented";
import { SectionLabel } from "../../../src/components/primitives/SectionLabel";
import { Wordmark } from "../../../src/components/primitives/Wordmark";
import { useFocusPref } from "../../../src/hooks/useFocusPref";
import { usePressScale } from "../../../src/hooks/usePressScale";
import { pressScale } from "../../../src/theme/motion";
import { color, font, track } from "../../../src/theme/tokens";
import { haptic } from "../../../src/utils/haptics";
import { focusCopy, KIND_ICON, KIND_TINT } from "../../../src/utils/item-kind";
import {
  type CalendarRange,
  type CalendarStyle,
  DEFAULT_CALENDAR_RANGE,
  DEFAULT_CALENDAR_STYLE,
  getCalendarRange,
  getCalendarStyle,
  setCalendarRange as savePrefRange,
} from "../../../src/utils/profile-prefs";
import { type BucketKey, bucketIcon, dayAndOffset } from "../../../src/utils/time";

const GROUPS: BucketKey[] = ["Morning", "Afternoon", "Evening", "Night"];

const DELETE_W = 92;

// The red delete action grows in with the swipe, and ticks once the swipe has
// gone far enough to stay open.
function DeleteAction({ progress, onPress }: { progress: SharedValue<number>; onPress: () => void }) {
  useAnimatedReaction(
    () => progress.get() >= 1,
    (open, wasOpen) => {
      if (open && wasOpen === false) scheduleOnRN(haptic.light);
    }
  );
  const contentStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.2, 0.8], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.get(), [0, 1], [0.6, 1], Extrapolation.CLAMP) }],
  }));
  return (
    <Pressable
      onPress={onPress}
      style={styles.deleteAction}
      accessibilityRole="button"
      accessibilityLabel="Delete"
    >
      <Animated.View style={[{ alignItems: "center", gap: 4 }, contentStyle]}>
        <Icon name="Trash2" size={20} color="#fff" />
        <Text style={styles.deleteLabel}>Delete</Text>
      </Animated.View>
    </Pressable>
  );
}

function SwipeRow({
  med,
  first,
  onOpen,
  onDelete,
}: {
  med: Medication;
  first: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  return (
    <ReanimatedSwipeable
      friction={2}
      rightThreshold={36}
      overshootRight={false}
      renderRightActions={(progress, _translation, methods) => (
        <DeleteAction
          progress={progress}
          onPress={() => {
            // Close the row so it isn't left hanging open if they keep it.
            methods.close();
            onDelete();
          }}
        />
      )}
    >
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={rowLabel(med)}
        accessibilityHint="Opens details"
        // Swiping isn't discoverable with a screen reader; offer Delete as an action.
        accessibilityActions={[{ name: "delete", label: "Delete" }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "delete") onDelete();
        }}
        style={({ pressed }) => [
          styles.row,
          !first && styles.rowDivider,
          { backgroundColor: pressed ? color.pale : color.surface },
        ]}
      >
        {/* Kind icon is colour + shape only; the row label says it in words. */}
        <View style={[styles.rowIcon, { backgroundColor: KIND_TINT[med.kind].bg }]}>
          <Icon name={KIND_ICON[med.kind]} size={20} color={KIND_TINT[med.kind].fg} strokeWidth={1.8} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.medium, fontSize: 16, color: color.ink }} numberOfLines={2}>
            {med.name}
          </Text>
          <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }}>
            {med.dose ? `${med.dose} · ${med.freq}` : med.freq}
            {courseLabel(med)}
          </Text>
        </View>
        <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.forest }}>
          {med.asNeeded ? "" : med.time}
        </Text>
        <Icon name="ChevronRight" size={18} color="#C9C8C2" />
      </Pressable>
    </ReanimatedSwipeable>
  );
}

// Spoken summary of a row: the kind (shown only as an icon) and every detail.
function rowLabel(med: Medication): string {
  const parts = [
    med.name,
    med.kind === "supplement" ? "supplement" : "",
    med.dose,
    med.freq.replace("×", " times"),
    courseLabel(med).replace(" · ", ""),
    med.asNeeded ? "" : med.time,
  ];
  return parts.filter(Boolean).join(", ");
}

function courseLabel(med: Medication): string {
  const c = courseProgress(med);
  if (!c) return "";
  if (c.done) return " · Course finished";
  return c.daysLeft === 0 ? " · Last day" : ` · ${c.daysLeft} day${c.daysLeft === 1 ? "" : "s"} left`;
}

export default function MedicationsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const store = useStore();
  const focus = useFocusPref();
  const copy = focusCopy(focus);

  const [meds, setMeds] = useState<Medication[]>([]);
  // `loaded` gates the first paint; `refreshing` is only for a user's pull, so
  // background focus refreshes don't spin the indicator every time.
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // First load failed, so there's nothing to show. A failed refresh keeps
  // the last good list on screen instead.
  const [loadError, setLoadError] = useState(false);
  const hasData = useRef(false);
  const toast = useToast();
  const [tab, setTab] = useState<"list" | "calendar">("list");
  const scrollRef = useRef<ScrollViewInstance>(null);
  // The scroll view's native gesture, handed to the calendar so up/down swipes
  // on the month grid change the month instead of scrolling the page. The
  // wrapper only reports it when its handler changes.
  const [scrollGesture, setScrollGesture] = useState<PanGestureConfig["block"]>();
  const addPress = usePressScale(pressScale.icon);

  const [calStyle, setCalStyle] = useState<CalendarStyle>(DEFAULT_CALENDAR_STYLE);
  const [range, setRange] = useState<CalendarRange>(DEFAULT_CALENDAR_RANGE);
  const [anchor, setAnchor] = useState(dayjs());

  const loadedAt = useRef(dayAndOffset());

  const load = useCallback(async () => {
    if (!user) return;
    // Days left in a course and the calendar's "today" are worked out while
    // drawing, and the calendar remembers each med's start day in local time.
    // So a new day or time zone needs new objects, even if the load then fails
    // or finds nothing new.
    const now = dayAndOffset();
    if (now !== loadedAt.current) {
      loadedAt.current = now;
      setMeds((prev) => prev.map((m) => ({ ...m })));
    }
    try {
      const docs = await store.meds.list();
      const list = sortByTime(docs.map((d) => toMedication(d, false)));
      // A reload that finds nothing new keeps the old objects, so the screen
      // isn't redrawn every time it comes into focus.
      setMeds((prev) => replaceEqualDeep(prev, list));
      hasData.current = true;
      setLoadError(false);
      return true;
    } catch (e) {
      if (__DEV__) console.warn("[medications] load failed", e);
      if (!hasData.current) setLoadError(true);
      return false;
    } finally {
      setLoaded(true);
    }
  }, [user, store]);

  const onPullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const ok = await load();
      if (!ok && hasData.current) toast("error", "Couldn't refresh. Showing what was last loaded.");
    } finally {
      setRefreshing(false);
    }
  }, [load, toast]);

  useFocusEffect(
    useCallback(() => {
      load();
      getCalendarStyle().then(setCalStyle);
      getCalendarRange().then(setRange);
    }, [load])
  );

  const onChangeRange = (r: CalendarRange) => {
    setRange(r);
    savePrefRange(r);
  };

  const onDelete = (med: Medication) =>
    router.push(
      `/delete-medication?id=${med.id}&name=${encodeURIComponent(med.name)}` as never
    );

  const isEmpty = meds.length === 0;
  // The filter only appears once both kinds are in the list.
  const [filter, setFilter] = useState<"all" | "medication" | "supplement">("all");
  const hasBoth = meds.some((m) => m.kind === "supplement") && meds.some((m) => m.kind === "medication");
  const shown = hasBoth && filter !== "all" ? meds.filter((m) => m.kind === filter) : meds;

  return (
    <LightBackground>
      <ScrollToTop target={scrollRef} />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          ref={scrollRef}
          onGestureUpdate_CAN_CAUSE_INFINITE_RERENDER={setScrollGesture}
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onPullRefresh} tintColor={color.teal} />
          }
        >
          {/* Header */}
          <View style={styles.header}>
            <Wordmark size={20} />
            <Animated.View style={addPress.style}>
              <Pressable
                onPress={() => {
                  haptic.light();
                  router.push("/quick-add" as never);
                }}
                onPressIn={addPress.onPressIn}
                onPressOut={addPress.onPressOut}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={copy.addCta}
                style={styles.addBtn}
              >
                <Icon name="Plus" size={20} color="#fff" strokeWidth={2.4} />
              </Pressable>
            </Animated.View>
          </View>

          <Text style={styles.title}>{copy.listTitle}</Text>

          {/* List / Calendar toggle */}
          <Segmented
            options={[
              { value: "list", label: "List", icon: "Pill" },
              { value: "calendar", label: "Calendar", icon: "Calendar" },
            ]}
            value={tab}
            onChange={setTab}
            fontSize={14}
          />

          {!loaded ? null : loadError ? (
            <LoadError title="Couldn't load your medications" onRetry={onPullRefresh} retrying={refreshing} />
          ) : tab === "list" ? (
            isEmpty ? (
              <Animated.View key="empty" entering={FadeIn.duration(240)}>
                <ListEmpty
                  title={focus === "supplements" ? "No supplements yet" : "No medications yet"}
                  addLabel={copy.addCta}
                  onAdd={() => router.push("/quick-add" as never)}
                />
              </Animated.View>
            ) : (
              // Keyed per tab so switching List ↔ Calendar cross-fades.
              <Animated.View key="list" entering={FadeInDown.duration(260)} style={{ marginTop: 18 }}>
                {hasBoth ? (
                  <View style={styles.filters}>
                    {(
                      [
                        { value: "all", label: "All" },
                        { value: "medication", label: "Medications" },
                        { value: "supplement", label: "Supplements" },
                      ] as const
                    ).map((f) => {
                      const on = filter === f.value;
                      const supp = f.value === "supplement";
                      return (
                        <Pressable
                          key={f.value}
                          onPress={() => {
                            haptic.selection();
                            setFilter(f.value);
                          }}
                          hitSlop={{ top: 6, bottom: 6 }}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}
                          style={[
                            styles.filterChip,
                            on && { backgroundColor: supp ? color.honey : color.forest, borderColor: "transparent" },
                          ]}
                        >
                          {f.value !== "all" ? (
                            <Icon
                              name={KIND_ICON[f.value]}
                              size={13}
                              color={on ? "#fff" : KIND_TINT[f.value].fg}
                              strokeWidth={2}
                            />
                          ) : null}
                          <Text style={[styles.filterText, on && { color: "#fff" }]}>{f.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
                {[...GROUPS, "As needed" as const].map((g) => {
                  const items = shown.filter((m) => (g === "As needed" ? m.asNeeded : !m.asNeeded && m.group === g));
                  if (!items.length) return null;
                  return (
                    <View key={g}>
                      <SectionLabel
                        leftIcon={
                          <Icon
                            name={g === "As needed" ? "Plus" : bucketIcon(g)}
                            size={13}
                            color={color.gray}
                            strokeWidth={1.8}
                          />
                        }
                        style={{ paddingTop: 14 }}
                      >
                        {g}
                      </SectionLabel>
                      <View style={styles.card}>
                        {items.map((m, i) => (
                          <SwipeRow
                            key={m.id}
                            med={m}
                            first={i === 0}
                            onOpen={() => router.push(`/(app)/medication/${m.id}` as never)}
                            onDelete={() => onDelete(m)}
                          />
                        ))}
                      </View>
                    </View>
                  );
                })}

                <Text style={styles.swipeHint}>Swipe an item left to delete it.</Text>

                <Button
                  variant="ghost"
                  onPress={() => router.push("/quick-add" as never)}
                  leftIcon={<Icon name="Plus" size={18} color={color.accent} />}
                  style={{ marginTop: 16 }}
                >
                  {copy.addCta}
                </Button>
              </Animated.View>
            )
          ) : (
            <Animated.View key="calendar" entering={FadeInDown.duration(260)} style={{ marginTop: 18 }}>
              <MedCalendar
                meds={meds}
                style={calStyle}
                range={range}
                anchor={anchor}
                onChangeAnchor={setAnchor}
                onChangeRange={onChangeRange}
                onOpenMed={(id) => router.push(`/(app)/medication/${id}` as never)}
                scrollGesture={scrollGesture}
              />
              <Text style={styles.swipeHint}>
                Calendar style ({calStyle}) can be changed in You → Calendar view.
              </Text>
            </Animated.View>
          )}
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

function ListEmpty({ title, addLabel, onAdd }: { title: string; addLabel: string; onAdd: () => void }) {
  return (
    <View style={{ alignItems: "center", paddingTop: 70, paddingHorizontal: 16 }}>
      <View style={styles.emptyIcon}>
        <Icon name="Pill" size={30} color={color.teal} strokeWidth={1.8} />
      </View>
      <Text style={{ fontFamily: font.serif, fontSize: 28, letterSpacing: track(28), color: color.ink, textAlign: "center", marginTop: 14 }}>
        {title}
      </Text>
      <Text
        style={{
          fontFamily: font.regular,
          fontSize: 15,
          color: color.gray,
          textAlign: "center",
          marginTop: 10,
          maxWidth: 260,
          lineHeight: 22,
        }}
      >
        Scan a label with the + button, or add one manually below.
      </Text>
      <Button
        onPress={onAdd}
        leftIcon={<Icon name="Plus" size={18} color="#fff" />}
        style={{ marginTop: 22, minWidth: 220 }}
      >
        {addLabel}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 4,
    paddingBottom: 10,
  },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: color.teal,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: font.serif,
    fontSize: 38,
    color: color.ink,
    letterSpacing: -0.5,
    marginBottom: 16,
  },
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.hairline,
    borderRadius: 22,
    overflow: "hidden",
  },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 2 },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.inputBorder,
    backgroundColor: color.surface,
  },
  filterText: { fontFamily: font.medium, fontSize: 13, color: color.ink },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.06)",
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: color.pale,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteAction: {
    backgroundColor: color.danger,
    justifyContent: "center",
    alignItems: "center",
    width: DELETE_W,
  },
  deleteLabel: {
    fontFamily: font.medium,
    fontSize: 12,
    color: "#fff",
  },
  swipeHint: {
    fontFamily: font.regular,
    fontSize: 12,
    color: color.gray,
    textAlign: "center",
    marginTop: 14,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: color.pale,
    alignItems: "center",
    justifyContent: "center",
  },
});
