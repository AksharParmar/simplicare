// Review parsed label fields -> prefilled add-medication.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { cloudErrorMessage } from "../../../lib/api/cloud-errors";
import { scanLabel } from "../../../lib/api/scan";
import { scheduleMedReminder } from "../../../lib/notifications";
import { useStore } from "../../../lib/store";
import {
  type Freq,
  FrequencyPicker,
} from "../../../src/components/feature/FrequencyPicker";
import { DoseTimes } from "../../../src/components/feature/DoseTimes";
import { IntervalDaysField } from "../../../src/components/feature/IntervalDaysField";
import { LightBackground } from "../../../src/components/layout/LightBackground";
import { NavHeader } from "../../../src/components/layout/NavHeader";
import { Button } from "../../../src/components/primitives/Button";
import { Field } from "../../../src/components/primitives/Field";
import { Icon } from "../../../src/components/primitives/Icon";
import { Pill } from "../../../src/components/primitives/Pill";
import { color, font } from "../../../src/theme/tokens";
import { nextOccurrenceISO, resizeTimesForFreq } from "../../../src/utils/time";

export default function ScanResultScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ uri?: string }>();
  const uri = params.uri ?? null;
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
  const [scanning, setScanning] = useState(Boolean(uri));
  // true = generic failure; a string = a specific reason to show the user.
  const [scanFailed, setScanFailed] = useState<boolean | string>(false);

  const onChangeFreq = (f: Freq) => {
    setFreq(f);
    setTimes((prev) => resizeTimesForFreq(prev, f));
  };

  // On mount, send the captured image to the scan-label function and prefill
  // whatever it reads. Anything it can't read stays empty for manual entry.
  useEffect(() => {
    if (!uri) return;
    let cancelled = false;
    (async () => {
      const result = await scanLabel(uri);
      if (cancelled) return;
      if ("error" in result) {
        setScanFailed(result.error === "failed" ? true : cloudErrorMessage(result.error, "label scanning"));
        setScanning(false);
        return;
      }
      const parsed = result.label;
      // Only fill fields the user hasn't already touched (the form is editable
      // while the scan runs, so we never clobber manual input).
      if (parsed.name) setName((prev) => (prev.trim() ? prev : parsed.name!));
      if (parsed.dosage) setDose((prev) => (prev.trim() ? prev : parsed.dosage!));
      if (parsed.frequency) setFreq((prev) => (prev !== "once" ? prev : parsed.frequency!));
      if (parsed.frequency === "custom" && parsed.customFrequency)
        setCustomFreq((prev) => (prev.trim() ? prev : parsed.customFrequency!));
      // Prefer the scanned dose times; fall back to the single time. Only apply
      // if the user hasn't already changed the default single 08:00 slot.
      const freqVal = (parsed.frequency ?? "once") as Freq;
      const scanned = (
        parsed.times?.filter((t) => /^\d{2}:\d{2}$/.test(t)) ??
        (parsed.timeHHmm && /^\d{2}:\d{2}$/.test(parsed.timeHHmm) ? [parsed.timeHHmm] : [])
      );
      if (scanned.length)
        setTimes((prev) =>
          prev.length === 1 && prev[0] === "08:00" ? resizeTimesForFreq(scanned, freqVal) : prev
        );
      if (parsed.note) setNote((prev) => (prev.trim() ? prev : parsed.note!));
      setScanning(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [uri]);

  const onSave = async () => {
    setError(null);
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
      router.dismissAll();
      router.replace("/(app)/home" as never);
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
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 130 }}
            showsVerticalScrollIndicator={false}
          >
            <NavHeader title="Review" onBack={() => router.back()} />

            <View style={{ alignItems: "center", marginTop: 4, gap: 12 }}>
              {uri ? (
                <View style={styles.preview}>
                  <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  <Pressable
                    onPress={() => router.back()}
                    hitSlop={8}
                    style={styles.rescan}
                  >
                    <Icon name="Camera" size={14} color="#fff" />
                    <Text style={styles.rescanText}>Rescan</Text>
                  </Pressable>
                </View>
              ) : null}
              {scanning ? (
                <View style={styles.scanningRow}>
                  <ActivityIndicator size="small" color={color.teal} />
                  <Text style={styles.scanningText}>Reading label… you can start typing.</Text>
                </View>
              ) : (
                <>
                  <Pill tone="pale" leftIcon={<Icon name="Info" size={12} color={color.forest} />}>
                    {scanFailed ? "Couldn't auto-read · enter manually" : "Scanned from label · review and edit"}
                  </Pill>
                  <Text style={styles.hint}>
                    {typeof scanFailed === "string"
                      ? `${scanFailed} You can type the details below.`
                      : scanFailed
                      ? "We couldn't read this label automatically. Type the details below — the photo stays attached for reference."
                      : "We filled these in from your label. Double-check each field and fix anything that looks off."}
                  </Text>
                </>
              )}
            </View>

            <View style={{ gap: 14, marginTop: 22 }}>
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
                placeholder="e.g. Take with food, avoid alcohol, refill by date"
                multiline
                autoCapitalize="sentences"
              />

              {error ? (
                <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.danger }}>
                  {error}
                </Text>
              ) : null}

              <Button onPress={onSave} loading={saving} style={{ marginTop: 6 }}>
                Save medication
              </Button>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LightBackground>
  );
}

const styles = StyleSheet.create({
  preview: {
    width: "100%",
    height: 180,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: color.pale,
    position: "relative",
  },
  rescan: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  rescanText: {
    fontFamily: font.medium,
    fontSize: 12,
    color: "#fff",
  },
  hint: {
    fontFamily: font.regular,
    fontSize: 13,
    color: color.gray,
    textAlign: "center",
    paddingHorizontal: 12,
    lineHeight: 19,
    marginTop: 2,
  },
  label: {
    fontFamily: font.regular,
    fontSize: 13,
    color: color.gray,
    marginBottom: 7,
  },
  scanningRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: color.pale,
  },
  scanningText: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.forest,
  },
});
