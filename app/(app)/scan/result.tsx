// Review parsed label fields -> prefilled add-medication.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { cloudErrorMessage } from "../../../lib/api/cloud-errors";
import { scanLabel } from "../../../lib/api/scan";
import { rescheduleAllReminders } from "../../../lib/notifications";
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
import { KindPicker } from "../../../src/components/feature/KindPicker";
import { useFocusPref } from "../../../src/hooks/useFocusPref";
import { defaultKindFor, type ItemKind } from "../../../src/utils/item-kind";
import { Icon } from "../../../src/components/primitives/Icon";
import { Pill } from "../../../src/components/primitives/Pill";
import { color, font } from "../../../src/theme/tokens";
import { haptic } from "../../../src/utils/haptics";
import { hasDuplicateTimes, nextOccurrenceISO, resizeTimesForFreq } from "../../../src/utils/time";
import { Tappable } from "../../../src/components/primitives/Tappable";

// Form rows rise in one after another rather than landing as a single block.
// The form arrives as one block: a short fade and rise, no per-field stagger.
const rise = (_i: number) => FadeInDown.duration(260).delay(80).withInitialValues({ transform: [{ translateY: 8 }] });

export default function ScanResultScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ uri?: string }>();
  const uri = params.uri ?? null;
  const store = useStore();

  const focus = useFocusPref();
  // Scanned labels default from focus; the user confirms the type below.
  const [kind, setKind] = useState<ItemKind>(() => defaultKindFor(focus));
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  // null until the label (or the user) says how often: a silent "Once" default
  // would look exactly like something read off the label.
  const [freq, setFreq] = useState<Freq | null>(uri ? null : "once");
  const [customFreq, setCustomFreq] = useState("");
  const [intervalDays, setIntervalDays] = useState(2);
  const [times, setTimes] = useState<string[]>(["08:00"]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(Boolean(uri));
  // true = generic failure; a string = a specific reason to show the user.
  const [scanFailed, setScanFailed] = useState<boolean | string>(false);
  // Which fields the scan actually filled, so each one can say where its
  // value came from ("From label" vs "Not on the label").
  const [fromLabel, setFromLabel] = useState({ name: false, dose: false, freq: false, times: false });
  const scanDone = !scanning && Boolean(uri);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const nameRef = useRef<TextInputInstance>(null);
  const doseRef = useRef<TextInputInstance>(null);

  // Any edit clears a stale validation message.
  const edited = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setError(null);
  };

  const onChangeFreq = (f: Freq) => {
    setFreq(f);
    setTimes((prev) => resizeTimesForFreq(prev, f));
    setError(null);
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
        haptic.error();
        return;
      }
      const parsed = result.label;
      // Only fill fields the user hasn't already touched (the form is editable
      // while the scan runs, so we never clobber manual input).
      if (parsed.name) setName((prev) => (prev.trim() ? prev : parsed.name!));
      if (parsed.dosage) setDose((prev) => (prev.trim() ? prev : parsed.dosage!));
      if (parsed.frequency) setFreq((prev) => prev ?? (parsed.frequency as Freq));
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
      setFromLabel({
        name: Boolean(parsed.name),
        dose: Boolean(parsed.dosage),
        freq: Boolean(parsed.frequency),
        times: scanned.length > 0,
      });
      setScanning(false);
      haptic.success();
    })();
    return () => {
      cancelled = true;
    };
  }, [uri]);

  const onSave = async () => {
    setError(null);
    // Supplements can skip the amount, as in the manual add form.
    if (!name.trim() || (kind !== "supplement" && !dose.trim())) {
      // Bring the first empty field back into view.
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      (name.trim() ? doseRef : nameRef).current?.focus();
      return setError("Name and dosage are required.");
    }
    if (freq === null) {
      haptic.error();
      return setError("Choose how often you take it. The label didn't say.");
    }
    if (freq === "custom" && !customFreq.trim())
      return setError("Describe the custom frequency.");
    if (times.some((t) => nextOccurrenceISO(t) === null))
      return setError("Please set a valid time for each dose.");
    if (hasDuplicateTimes(times)) return setError("Two doses are set to the same time.");
    const iso = nextOccurrenceISO(times[0])!;
    setSaving(true);
    try {
      await store.meds.create({
        name: name.trim(),
        dosage: dose.trim(),
        frequency:
          freq === "custom" ? customFreq.trim() : freq === "everyX" ? `every:${intervalDays}` : freq,
        timeHHmm: times[0],
        times,
        timeOfDayISO: iso,
        note: note.trim() || undefined,
        kind,
        followUp: kind === "medication",
      });
      await rescheduleAllReminders(await store.meds.list());
      // Pop back to the existing tabs (closing any modal and pushed screens on
      // the way) rather than replacing, which could leave stale screens behind.
      router.dismissTo("/(app)/home" as never);
    } catch (e) {
      if (__DEV__) console.warn("[scan] save failed", e);
      setError("Couldn't save the medication. Check your connection and try again.");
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
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            // Pushed over the tabs, so only the home indicator needs clearing.
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: insets.bottom + 32 }}
            showsVerticalScrollIndicator={false}
          >
            <NavHeader title="Review" onBack={() => router.back()} />

            <View style={{ alignItems: "center", marginTop: 4, gap: 12 }}>
              {uri ? (
                <Animated.View entering={FadeIn.duration(280)} style={styles.preview}>
                  <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  <Tappable
                    onPress={() => router.back()}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Rescan label"
                    style={styles.rescan}
                  >
                    <Icon name="Camera" size={14} color="#fff" />
                    <Text style={styles.rescanText}>Rescan</Text>
                  </Tappable>
                </Animated.View>
              ) : null}
              {/* The outcome fades up in the spinner's place, so the swap never
                  lands as a hard cut. */}
              {scanning ? (
                <Animated.View entering={FadeIn.duration(200)} style={styles.scanningRow}>
                  <ActivityIndicator size="small" color={color.teal} />
                  <Text style={styles.scanningText}>Reading label… you can start typing.</Text>
                </Animated.View>
              ) : (
                <Animated.View
                  entering={FadeInDown.duration(320).delay(120)}
                  style={{ alignItems: "center", gap: 12 }}
                >
                  <Pill tone="pale" leftIcon={<Icon name="Info" size={12} color={color.forest} />}>
                    {scanFailed ? "Couldn't auto-read · enter manually" : "Scanned from label · review and edit"}
                  </Pill>
                  <Text style={styles.hint}>
                    {typeof scanFailed === "string"
                      ? `${scanFailed} You can type the details below.`
                      : scanFailed
                      ? "We couldn't read this label automatically. Type the details below and check them against the photo."
                      : "Check each field against the label. Anything marked “Not on the label” needs you to set it."}
                  </Text>
                </Animated.View>
              )}
            </View>

            <View style={{ gap: 14, marginTop: 22 }}>
              <Animated.View entering={rise(0)}>
                <KindPicker value={kind} onChange={setKind} />
              </Animated.View>
              <Animated.View entering={rise(0)}>
                <Field
                  label={kind === "supplement" ? "Supplement name" : "Medication name"}
                  value={name}
                  onChangeText={edited(setName)}
                  placeholder="e.g. Metformin"
                  autoCapitalize="words"
                  autoCorrect={false}
                  inputRef={nameRef}
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => doseRef.current?.focus()}
                />
                {scanDone ? <Source found={fromLabel.name && !!name.trim()} /> : null}
              </Animated.View>
              <Animated.View entering={rise(1)}>
                <Field
                  label="Dosage"
                  value={dose}
                  onChangeText={edited(setDose)}
                  placeholder="e.g. 500 mg, 1 tablet"
                  autoCorrect={false}
                  inputRef={doseRef}
                  returnKeyType="done"
                />
                {scanDone ? <Source found={fromLabel.dose && !!dose.trim()} /> : null}
              </Animated.View>

              <Animated.View entering={rise(2)}>
                <Text style={styles.label}>Frequency</Text>
                <FrequencyPicker value={freq} onChange={onChangeFreq} />
                {scanDone ? (
                  <Source found={fromLabel.freq} missing={freq === null ? "Not on the label · choose one" : undefined} />
                ) : null}
              </Animated.View>

              {/* Conditional rows fade in on their own when the frequency changes. */}
              {freq === "custom" ? (
                <Animated.View entering={FadeInDown.duration(260)}>
                  <Field
                    label="Custom frequency"
                    value={customFreq}
                    onChangeText={edited(setCustomFreq)}
                    placeholder="e.g. Every 8 hours"
                  />
                </Animated.View>
              ) : null}

              {freq === "everyX" ? (
                <Animated.View entering={FadeInDown.duration(260)}>
                  <IntervalDaysField value={intervalDays} onChange={edited(setIntervalDays)} />
                </Animated.View>
              ) : null}

              <Animated.View entering={rise(3)}>
                <Text style={styles.label}>{times.length > 1 ? "Times" : "Time"}</Text>
                <DoseTimes freq={freq ?? "once"} times={times} onChange={edited(setTimes)} />
                {scanDone ? (
                  <Source found={fromLabel.times} missing="Not on the label · check the time" />
                ) : null}
              </Animated.View>

              <Animated.View entering={rise(4)}>
                <Field
                  label="Special instructions"
                  value={note}
                  onChangeText={edited(setNote)}
                  placeholder="e.g. Take with food, avoid alcohol, refill by date"
                  multiline
                  autoCapitalize="sentences"
                />
              </Animated.View>

              {error ? (
                <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
                  <Text
                    accessibilityLiveRegion="polite"
                    accessibilityRole="alert"
                    style={{ fontFamily: font.regular, fontSize: 13, color: color.danger }}
                  >
                    {error}
                  </Text>
                </Animated.View>
              ) : null}

              <Animated.View entering={rise(5)}>
                <Button onPress={onSave} loading={saving} style={{ marginTop: 6 }}>
                  Save medication
                </Button>
              </Animated.View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LightBackground>
  );
}

// Where a reviewed field's value came from. A scan of a medication label is a
// draft: the person has to be able to tell read values from defaults.
function Source({ found, missing = "Not on the label · fill this in" }: { found: boolean; missing?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
      <Icon
        name={found ? "Check" : "CircleAlert"}
        size={13}
        color={found ? color.accent : color.danger}
        strokeWidth={2}
      />
      <Text style={{ fontFamily: font.regular, fontSize: 13, color: found ? color.accent : color.danger }}>
        {found ? "From label" : missing}
      </Text>
    </View>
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
    marginBottom: 8,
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
