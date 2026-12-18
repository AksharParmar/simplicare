// Full medication list.
import { useFocusEffect } from "@react-navigation/native";
import dayjs from "dayjs";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { SafeAreaView } from "react-native-safe-area-context";
import { type Medication, sortByTime, toMedication } from "../../lib/api/medications";
import { useAuth } from "../../lib/auth-context";
import { useStore } from "../../lib/store";
import { MedCalendar } from "../../src/components/feature/MedCalendar";
import { LightBackground } from "../../src/components/layout/LightBackground";
import { Button } from "../../src/components/primitives/Button";
import { Icon } from "../../src/components/primitives/Icon";
import { SectionLabel } from "../../src/components/primitives/SectionLabel";
import { Wordmark } from "../../src/components/primitives/Wordmark";
import { color, font } from "../../src/theme/tokens";
import {
  type CalendarRange,
  type CalendarStyle,
  DEFAULT_CALENDAR_RANGE,
  DEFAULT_CALENDAR_STYLE,
  getCalendarRange,
  getCalendarStyle,
  setCalendarRange as savePrefRange,
} from "../../src/utils/profile-prefs";
import { type BucketKey, bucketIcon } from "../../src/utils/time";

const GROUPS: BucketKey[] = ["Morning", "Afternoon", "Evening", "Night"];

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
      renderRightActions={() => (
        <Pressable onPress={onDelete} style={styles.deleteAction}>
          <Icon name="Trash2" size={20} color="#fff" />
          <Text style={styles.deleteLabel}>Delete</Text>
        </Pressable>
      )}
    >
      <Pressable
        onPress={onOpen}
        style={({ pressed }) => [
          styles.row,
          !first && styles.rowDivider,
          { backgroundColor: pressed ? color.pale : color.surface },
        ]}
      >
        <View style={styles.rowIcon}>
          <Icon name="Pill" size={20} color={color.teal} strokeWidth={1.8} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.medium, fontSize: 16, color: color.ink }} numberOfLines={1}>
            {med.name}
          </Text>
          <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }} numberOfLines={1}>
            {med.dose} · {med.freq}
          </Text>
        </View>
        <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.forest }}>{med.time}</Text>
        <Icon name="ChevronRight" size={18} color="#C9C8C2" />
      </Pressable>
    </ReanimatedSwipeable>
  );
}

export default function MedicationsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const store = useStore();

  const [meds, setMeds] = useState<Medication[]>([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"list" | "calendar">("list");

  const [calStyle, setCalStyle] = useState<CalendarStyle>(DEFAULT_CALENDAR_STYLE);
  const [range, setRange] = useState<CalendarRange>(DEFAULT_CALENDAR_RANGE);
  const [anchor, setAnchor] = useState(dayjs());

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const docs = await store.meds.list();
      setMeds(sortByTime(docs.map((d) => toMedication(d, false))));
    } finally {
      setLoading(false);
    }
  }, [user, store]);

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

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={load} tintColor={color.teal} />
          }
        >
          {/* Header */}
          <View style={styles.header}>
            <Wordmark size={20} />
            <Pressable onPress={() => router.push("/quick-add" as never)} hitSlop={6} style={styles.addBtn}>
              <Icon name="Plus" size={20} color="#fff" strokeWidth={2.4} />
            </Pressable>
          </View>

          <Text style={styles.title}>My medications</Text>

          {/* List / Calendar toggle */}
          <View style={styles.segment}>
            {(["list", "calendar"] as const).map((t) => {
              const on = t === tab;
              return (
                <Pressable
                  key={t}
                  onPress={() => setTab(t)}
                  style={[styles.segmentItem, { backgroundColor: on ? color.surface : "transparent" }]}
                >
                  <Icon
                    name={t === "list" ? "Pill" : "Calendar"}
                    size={15}
                    color={on ? color.forest : color.gray}
                    strokeWidth={1.8}
                  />
                  <Text style={{ fontFamily: font.medium, fontSize: 14, color: on ? color.forest : color.gray }}>
                    {t === "list" ? "List" : "Calendar"}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {tab === "list" ? (
            isEmpty ? (
              <ListEmpty onAdd={() => router.push("/quick-add" as never)} />
            ) : (
              <View style={{ marginTop: 18 }}>
                {GROUPS.map((g) => {
                  const items = meds.filter((m) => m.group === g);
                  if (!items.length) return null;
                  return (
                    <View key={g}>
                      <SectionLabel
                        leftIcon={
                          <Icon name={bucketIcon(g)} size={13} color={color.gray} strokeWidth={1.8} />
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

                <Text style={styles.swipeHint}>Swipe a medication left to delete it.</Text>

                <Button
                  variant="ghost"
                  onPress={() => router.push("/quick-add" as never)}
                  leftIcon={<Icon name="Plus" size={18} color={color.teal} />}
                  style={{ marginTop: 16 }}
                >
                  Add medication
                </Button>
              </View>
            )
          ) : (
            <View style={{ marginTop: 18 }}>
              <MedCalendar
                meds={meds}
                style={calStyle}
                range={range}
                anchor={anchor}
                onChangeAnchor={setAnchor}
                onChangeRange={onChangeRange}
                onOpenMed={(id) => router.push(`/(app)/medication/${id}` as never)}
              />
              <Text style={styles.swipeHint}>
                Calendar style ({calStyle}) can be changed in You → Calendar view.
              </Text>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

function ListEmpty({ onAdd }: { onAdd: () => void }) {
  return (
    <View style={{ alignItems: "center", paddingTop: 70, paddingHorizontal: 16 }}>
      <View style={styles.emptyIcon}>
        <Icon name="Pill" size={30} color={color.teal} strokeWidth={1.8} />
      </View>
      <Text style={{ fontFamily: font.serif, fontSize: 28, color: color.ink, textAlign: "center", marginTop: 14 }}>
        No medications yet.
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
        Add medication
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
  segment: {
    flexDirection: "row",
    backgroundColor: color.pale,
    borderRadius: 12,
    padding: 3,
  },
  segmentItem: {
    flex: 1,
    flexDirection: "row",
    gap: 7,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.hairline,
    borderRadius: 22,
    overflow: "hidden",
  },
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
    width: 92,
    gap: 3,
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
