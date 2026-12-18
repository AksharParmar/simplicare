// Add / edit a medication.
import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { type Medication, toMedication } from "../../../../lib/api/medications";
import { scheduleMedReminder } from "../../../../lib/notifications";
import { useStore } from "../../../../lib/store";
import { DoseTimes } from "../../../../src/components/feature/DoseTimes";
import { type Freq, FrequencyPicker, freqValue } from "../../../../src/components/feature/FrequencyPicker";
import { IntervalDaysField } from "../../../../src/components/feature/IntervalDaysField";
import { LightBackground } from "../../../../src/components/layout/LightBackground";
import { NavHeader } from "../../../../src/components/layout/NavHeader";
import { Button } from "../../../../src/components/primitives/Button";
import { Field } from "../../../../src/components/primitives/Field";
import { Icon } from "../../../../src/components/primitives/Icon";
import { color, font } from "../../../../src/theme/tokens";
import { intervalDaysOf, nextOccurrenceISO, resizeTimesForFreq } from "../../../../src/utils/time";

export default function MedicationEdit() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const store = useStore();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [med, setMed] = useState<Medication | null>(null);
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [freq, setFreq] = useState<Freq>("once");
  const [customFreq, setCustomFreq] = useState("");
  const [intervalDays, setIntervalDays] = useState(2);
  const [times, setTimes] = useState<string[]>(["08:00"]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onChangeFreq = (f: Freq) => {
    setFreq(f);
    setTimes((prev) => resizeTimesForFreq(prev, f));
  };

  const load = useCallback(async () => {
    if (!params.id) return;
    setLoading(true);
    try {
      const doc = await store.meds.get(params.id);
      const m = toMedication(doc, false);
      setMed(m);
      setName(m.name);
      setDose(m.dose);
      const f = freqValue(doc.frequency);
      setFreq(f);
      if (f === "custom") setCustomFreq(doc.frequency);
      if (f === "everyX") setIntervalDays(intervalDaysOf(doc.frequency) ?? 2);
      setTimes(m.times);
      setNote(m.note ?? "");
    } finally {
      setLoading(false);
    }
  }, [params.id, store]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onSave = async () => {
    setError(null);
    if (!med) return;
    if (!name.trim() || !dose.trim()) return setError("Name and dosage are required.");
    if (freq === "custom" && !customFreq.trim()) return setError("Describe the frequency.");
    if (times.some((t) => nextOccurrenceISO(t) === null))
      return setError("Please set a valid time for each dose.");
    const iso = nextOccurrenceISO(times[0])!;

    setSaving(true);
    try {
      const updated = await store.meds.update(med.id, {
        name: name.trim(),
        dosage: dose.trim(),
        frequency:
          freq === "custom" ? customFreq.trim() : freq === "everyX" ? `every:${intervalDays}` : freq,
        timeHHmm: times[0],
        times,
        timeOfDayISO: iso,
        note: note.trim() || undefined,
      });
      await scheduleMedReminder(updated);
      router.replace(`/(app)/medication/${med.id}` as never);
    } catch (e) {
      const msg = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Failed to save.";
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading || !med) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={color.teal} />
        </SafeAreaView>
      </LightBackground>
    );
  }

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 110 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <NavHeader title="Edit medication" onBack={() => router.back()} />

            <View style={{ gap: 16, marginTop: 8 }}>
              <Field label="Medication name" value={name} onChangeText={setName} placeholder="e.g. Metformin" autoCapitalize="words" />
              <Field label="Dosage" value={dose} onChangeText={setDose} placeholder="e.g. 500 mg, 1 tablet" />
              <View>
                <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginBottom: 7 }}>
                  Frequency
                </Text>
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
                <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginBottom: 7 }}>
                  {times.length > 1 ? "Times" : "Time"}
                </Text>
                <DoseTimes freq={freq} times={times} onChange={setTimes} />
              </View>

              <Field label="Instructions (optional)" value={note} onChangeText={setNote} placeholder="Take with food, water…" multiline />

              {error ? (
                <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.danger }}>
                  {error}
                </Text>
              ) : null}

              <Button onPress={onSave} loading={saving} style={{ marginTop: 8 }}>
                Save changes
              </Button>

              <Button
                variant="danger"
                onPress={() => router.push(`/delete-medication?id=${med.id}&name=${encodeURIComponent(med.name)}` as never)}
                leftIcon={<Icon name="Trash2" size={18} color={color.danger} />}
                style={{ marginTop: 4 }}
              >
                Delete medication
              </Button>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LightBackground>
  );
}
