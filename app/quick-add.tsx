// Transparent '+' modal — routes to Scan or manual add.
import { BlurView } from "expo-blur";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useAuth } from "../lib/auth-context";
import { scheduleMedReminder } from "../lib/notifications";
import { useStore } from "../lib/store";
import { DoseTimes } from "../src/components/feature/DoseTimes";
import { type Freq, FrequencyPicker } from "../src/components/feature/FrequencyPicker";
import { IntervalDaysField } from "../src/components/feature/IntervalDaysField";
import { Button } from "../src/components/primitives/Button";
import { Field } from "../src/components/primitives/Field";
import { Icon } from "../src/components/primitives/Icon";
import { color, font, shadow } from "../src/theme/tokens";
import { nextOccurrenceISO, resizeTimesForFreq } from "../src/utils/time";

export default function QuickAdd() {
  const router = useRouter();
  const { user } = useAuth();
  const store = useStore();
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [freq, setFreq] = useState<Freq>("once");
  const [customFreq, setCustomFreq] = useState("");
  const [intervalDays, setIntervalDays] = useState(2);
  const [times, setTimes] = useState<string[]>(["08:00"]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onChangeFreq = (f: Freq) => {
    setFreq(f);
    setTimes((prev) => resizeTimesForFreq(prev, f));
  };

  const close = () => router.back();

  const onSave = async () => {
    setError(null);
    if (!user) return setError("You must be signed in.");
    if (!name.trim() || !dose.trim()) return setError("Name and dosage are required.");
    if (freq === "custom" && !customFreq.trim())
      return setError("Describe the custom frequency.");
    if (times.some((t) => nextOccurrenceISO(t) === null))
      return setError("Please set a valid time for each dose.");
    const iso = nextOccurrenceISO(times[0])!;

    setSaving(true);
    try {
      const created = await store.meds.create({
        name: name.trim(),
        dosage: dose.trim(),
        frequency:
          freq === "custom" ? customFreq.trim() : freq === "everyX" ? `every:${intervalDays}` : freq,
        timeHHmm: times[0],
        times,
        timeOfDayISO: iso,
        note: note.trim() || undefined,
      });
      await scheduleMedReminder(created);
      close();
    } catch (e) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: unknown }).message)
          : "Failed to save.";
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      {/* Scrim — tappable to close. Sits behind the card. */}
      <Pressable
        onPress={close}
        style={[StyleSheet.absoluteFillObject, { backgroundColor: color.forestScrim }]}
      />

      {/* Centered floating card. KAV lifts it above the keyboard. */}
      <KeyboardAvoidingView
        style={styles.centerWrap}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        pointerEvents="box-none"
      >
        <View style={[styles.card, shadow.glassLight]}>
          <BlurView intensity={80} tint="light" style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, styles.cardFill]} />

          <View style={styles.cardHeader}>
            <Text style={styles.title}>Add a medication</Text>
            <Pressable onPress={close} hitSlop={10}>
              <Icon name="X" size={22} color={color.gray} />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 8 }}
          >
            <View style={{ gap: 14 }}>
              <Field
                label="Medication name"
                value={name}
                onChangeText={setName}
                placeholder="e.g. Metformin"
                autoCapitalize="words"
              />
              <Field
                label="Dosage"
                value={dose}
                onChangeText={setDose}
                placeholder="e.g. 500 mg, 1 tablet"
              />

              <View>
                <Text style={styles.label}>Frequency</Text>
                <FrequencyPicker value={freq} onChange={onChangeFreq} />
              </View>

              {freq === "custom" ? (
                <Field
                  label="Custom frequency"
                  value={customFreq}
                  onChangeText={setCustomFreq}
                  placeholder="e.g. Every 8 hours"
                />
              ) : null}

              {freq === "everyX" ? (
                <IntervalDaysField value={intervalDays} onChange={setIntervalDays} />
              ) : null}

              <View>
                <Text style={styles.label}>{times.length > 1 ? "Times" : "Time"}</Text>
                <DoseTimes freq={freq} times={times} onChange={setTimes} />
              </View>

              <Field
                label="Special instructions"
                value={note}
                onChangeText={setNote}
                placeholder="e.g. Take with food, avoid alcohol"
                multiline
                autoCapitalize="sentences"
              />

              {error ? (
                <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.danger }}>
                  {error}
                </Text>
              ) : null}

              <Button onPress={onSave} loading={saving} style={{ marginTop: 4 }}>
                Add medication
              </Button>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centerWrap: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  card: {
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.85)",
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 22,
    overflow: "hidden",
    maxHeight: "90%",
  },
  cardFill: {
    backgroundColor: "rgba(255,255,255,0.88)",
    borderRadius: 26,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  title: {
    fontFamily: font.serif,
    fontSize: 26,
    color: color.ink,
  },
  label: {
    fontFamily: font.regular,
    fontSize: 13,
    color: color.gray,
    marginBottom: 7,
  },
});
