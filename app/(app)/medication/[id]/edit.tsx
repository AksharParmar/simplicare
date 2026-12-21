// Add / edit a medication.
import { useFocusEffect, useLocalSearchParams, usePreventRemove, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { type Medication, toMedication } from "../../../../lib/api/medications";
import { rescheduleAllReminders } from "../../../../lib/notifications";
import { useStore } from "../../../../lib/store";
import { DoseTimes } from "../../../../src/components/feature/DoseTimes";
import { type Freq, FrequencyPicker, freqValue } from "../../../../src/components/feature/FrequencyPicker";
import { IntervalDaysField } from "../../../../src/components/feature/IntervalDaysField";
import { KindPicker } from "../../../../src/components/feature/KindPicker";
import {
  AsNeededPicker,
  CourseField,
  FollowUpToggle,
  WeekdayPicker,
} from "../../../../src/components/feature/ScheduleFields";
import type { ItemKind } from "../../../../src/utils/item-kind";
import { LightBackground } from "../../../../src/components/layout/LightBackground";
import { NavHeader } from "../../../../src/components/layout/NavHeader";
import { Button } from "../../../../src/components/primitives/Button";
import { Field } from "../../../../src/components/primitives/Field";
import { Icon } from "../../../../src/components/primitives/Icon";
import { Skeleton } from "../../../../src/components/primitives/Skeleton";
import { LoadError } from "../../../../src/components/feature/LoadError";
import { color, font } from "../../../../src/theme/tokens";
import { layoutSpring } from "../../../../src/theme/motion";
import { haptic } from "../../../../src/utils/haptics";
import {
  hasDuplicateTimes,
  intervalDaysOf,
  nextOccurrenceISO,
  resizeTimesForFreq,
} from "../../../../src/utils/time";

// Conditional fields fade in/out while the fields below glide to make room.
const layout = layoutSpring();
const fieldIn = FadeIn.duration(200);
const fieldOut = FadeOut.duration(120);

export default function MedicationEdit() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const store = useStore();
  const insets = useSafeAreaInsets();

  const [saving, setSaving] = useState(false);
  const [med, setMed] = useState<Medication | null>(null);
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [freq, setFreq] = useState<Freq>("once");
  const [customFreq, setCustomFreq] = useState("");
  const [intervalDays, setIntervalDays] = useState(2);
  const [times, setTimes] = useState<string[]>(["08:00"]);
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<ItemKind>("medication");
  const [asNeeded, setAsNeeded] = useState(false);
  // "" means cleared, so the update removes a previous end date.
  const [endDate, setEndDate] = useState<string | undefined>();
  const [courseOpen, setCourseOpen] = useState(false);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [followUp, setFollowUp] = useState(false);
  // Remembered so switching a medication to a supplement can say what changes.
  const [loadedKind, setLoadedKind] = useState<ItemKind>("medication");
  const perDay = freq === "once" || freq === "twice" || freq === "thrice";
  const supplement = kind === "supplement";
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  // The form as loaded, to tell real edits from an untouched form.
  const [initialForm, setInitialForm] = useState<string | null>(null);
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

  // Fill the form once per medication. This used to re-run on every focus,
  // which reset in-progress edits (e.g. after backing out of the delete
  // prompt) and blanked the screen to a spinner each time.
  useEffect(() => {
    if (!params.id) return;
    let cancelled = false;
    store.meds.get(params.id).then((doc) => {
      if (cancelled) return;
      const m = toMedication(doc, false);
      setName(m.name);
      setDose(m.dose);
      const f = m.asNeeded ? "once" : freqValue(doc.frequency);
      setFreq(f);
      if (f === "custom") setCustomFreq(doc.frequency);
      setAsNeeded(m.asNeeded);
      setEndDate(m.endDate);
      if (f === "everyX") setIntervalDays(intervalDaysOf(doc.frequency) ?? 2);
      setTimes(m.times);
      setNote(m.note ?? "");
      setKind(m.kind);
      setLoadedKind(m.kind);
      setWeekdays(m.weekdays ?? []);
      setFollowUp(m.followUp);
      setInitialForm(JSON.stringify([
        m.name.trim(),
        m.dose.trim(),
        f,
        f === "custom" ? doc.frequency.trim() : "",
        f === "everyX" ? (intervalDaysOf(doc.frequency) ?? 2) : 2,
        m.times,
        (m.note ?? "").trim(),
        m.kind,
        m.asNeeded,
        m.endDate ?? "",
        m.weekdays ?? [],
        m.followUp,
      ]));
      setMed(m);
      setLoadError(false);
    }).catch((e) => {
      // Usually deleted underneath us (the delete flow pops this screen);
      // otherwise a failed fetch, which gets a retry instead of a skeleton.
      if (__DEV__) console.warn("[edit] load failed", e);
      if (!cancelled) setLoadError(true);
    });
    return () => {
      cancelled = true;
    };
  }, [params.id, store, loadAttempt]);

  // Unsaved edits: back / swipe-back ask before throwing them away.
  const formSnapshot = JSON.stringify([
    name.trim(),
    dose.trim(),
    freq,
    customFreq.trim(),
    intervalDays,
    times,
    note.trim(),
    kind,
    asNeeded,
    endDate ?? "",
    weekdays,
    followUp,
  ]);
  const dirty = initialForm !== null && formSnapshot !== initialForm;
  // Saving or deleting leaves on purpose; that isn't abandoning edits.
  const [leaving, setLeaving] = useState(false);
  // Back from the delete prompt (cancelled): guard edits again.
  useFocusEffect(
    useCallback(() => {
      setLeaving(false);
    }, [])
  );
  const disableLeaveGuard = usePreventRemove(dirty && !saving && !leaving, ({ repeat }) => {
    Alert.alert("Discard changes?", `Your edits to this ${supplement ? "supplement" : "medication"} will be lost.`, [
      { text: "Keep editing", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });
  const leaveOnPurpose = () => {
    setLeaving(true);
    disableLeaveGuard();
  };

  const fail = (msg: string) => {
    haptic.error();
    setError(msg);
    // iOS ignores live regions; speak the error so VoiceOver users hear it.
    AccessibilityInfo.announceForAccessibility(msg);
  };

  const onSave = async () => {
    setError(null);
    if (!med) return;
    if (!name.trim() || (!supplement && !dose.trim())) {
      // Bring the first empty field back into view.
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      (name.trim() ? doseRef : nameRef).current?.focus();
      return fail(supplement ? "Give the supplement a name." : "Name and dosage are required.");
    }
    if (!asNeeded) {
      if (freq === "custom" && !customFreq.trim()) return fail("Describe the frequency.");
      if (times.some((t) => nextOccurrenceISO(t) === null))
        return fail("Please set a valid time for each dose.");
      if (hasDuplicateTimes(times)) return fail("Two doses are set to the same time.");
    }
    const iso = nextOccurrenceISO(times[0])!;

    setSaving(true);
    try {
      await store.meds.update(med.id, {
        name: name.trim(),
        dosage: dose.trim(),
        frequency: asNeeded
          ? "prn"
          : freq === "custom"
            ? customFreq.trim()
            : freq === "everyX"
              ? `every:${intervalDays}`
              : freq,
        timeHHmm: times[0],
        times,
        timeOfDayISO: iso,
        note: note.trim() || undefined,
        kind,
        asNeeded,
        endDate: asNeeded ? "" : endDate ?? "",
        weekdays: !asNeeded && perDay ? weekdays : [],
        followUp: !asNeeded && !supplement && followUp,
      });
      await rescheduleAllReminders(await store.meds.list());
      haptic.success();
      leaveOnPurpose();
      // Pop back to the detail screen (it refreshes in place on focus).
      // Replacing used to leave a second copy of the detail screen underneath.
      if (router.canGoBack()) router.back();
      else router.replace(`/(app)/medication/${med.id}` as never);
    } catch (e) {
      if (__DEV__) console.warn("[edit] save failed", e);
      fail("Couldn't save your changes. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!med) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
            <NavHeader title={supplement ? "Edit supplement" : "Edit medication"} onBack={() => router.back()} />
            {loadError ? (
              <LoadError
                title="Couldn't load this item"
                onRetry={() => {
                  setLoadError(false);
                  setLoadAttempt((n) => n + 1);
                }}
              />
            ) : (
            <View accessible accessibilityLabel="Loading" style={{ gap: 16, marginTop: 8 }}>
              {[0, 1].map((i) => (
                <View key={i} style={{ gap: 8 }}>
                  <Skeleton width={110} height={13} radius={6} />
                  <Skeleton height={52} radius={14} />
                </View>
              ))}
              <Skeleton height={44} radius={14} />
              <Skeleton height={52} radius={14} />
            </View>
            )}
          </View>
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
            ref={scrollRef}
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            contentContainerStyle={{
              paddingHorizontal: 24,
              paddingTop: 8,
              paddingBottom: insets.bottom + 32,
            }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <NavHeader title={supplement ? "Edit supplement" : "Edit medication"} onBack={() => router.back()} />

            <Animated.View entering={FadeIn.duration(220)} style={{ gap: 16, marginTop: 8 }}>
              <KindPicker value={kind} onChange={edited(setKind)} />
              {loadedKind === "medication" && supplement ? (
                <Animated.Text
                  entering={fieldIn}
                  exiting={fieldOut}
                  accessibilityLiveRegion="polite"
                  style={{
                    fontFamily: font.regular,
                    fontSize: 13,
                    lineHeight: 18,
                    color: color.danger,
                    marginTop: -6,
                  }}
                >
                  This turns off overdue alerts and the follow-up nudge for this item. Keep it as a Medication if
                  it&apos;s prescribed.
                </Animated.Text>
              ) : null}
              <Field
                label={supplement ? "Supplement name" : "Medication name"}
                value={name}
                onChangeText={edited(setName)}
                placeholder={supplement ? "e.g. Vitamin D3, Fish oil" : "e.g. Metformin"}
                autoCapitalize="words"
                autoCorrect={false}
                inputRef={nameRef}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => doseRef.current?.focus()}
              />
              <Field
                label={supplement ? "Amount (optional)" : "Dosage"}
                value={dose}
                onChangeText={edited(setDose)}
                placeholder={supplement ? "e.g. 2 softgels, 5 g" : "e.g. 500 mg, 1 tablet"}
                autoCorrect={false}
                inputRef={doseRef}
                returnKeyType="done"
              />
              <AsNeededPicker value={asNeeded} onChange={edited(setAsNeeded)} />
              {asNeeded ? null : (
              <Animated.View entering={fieldIn} exiting={fieldOut} layout={layout} style={{ gap: 16 }}>
              <View>
                <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginBottom: 8 }}>
                  Frequency
                </Text>
                <FrequencyPicker value={freq} onChange={onChangeFreq} />
              </View>
              {freq === "custom" ? (
                <Animated.View entering={fieldIn} exiting={fieldOut} layout={layout}>
                  <Field
                    label="Custom frequency"
                    value={customFreq}
                    onChangeText={edited(setCustomFreq)}
                    placeholder="e.g. Every 8 hours"
                  />
                </Animated.View>
              ) : null}

              {freq === "everyX" ? (
                <Animated.View entering={fieldIn} exiting={fieldOut} layout={layout}>
                  <IntervalDaysField value={intervalDays} onChange={edited(setIntervalDays)} />
                </Animated.View>
              ) : null}

              <Animated.View layout={layout}>
                <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginBottom: 8 }}>
                  {times.length > 1 ? "Times" : "Time"}
                </Text>
                <DoseTimes freq={freq} times={times} onChange={edited(setTimes)} />
              </Animated.View>

              {perDay ? (
                <Animated.View layout={layout} entering={fieldIn} exiting={fieldOut}>
                  <WeekdayPicker value={weekdays} onChange={edited(setWeekdays)} />
                </Animated.View>
              ) : null}

              <Animated.View layout={layout}>
                <CourseField
                  endDate={endDate}
                  onChange={edited(setEndDate)}
                  open={courseOpen}
                  onOpen={() => setCourseOpen(true)}
                />
              </Animated.View>

              {supplement ? null : (
                <Animated.View layout={layout} entering={fieldIn} exiting={fieldOut}>
                  <FollowUpToggle value={followUp} onChange={edited(setFollowUp)} />
                </Animated.View>
              )}
              </Animated.View>
              )}

              <Animated.View layout={layout}>
                <Field
                  label="Instructions (optional)"
                  value={note}
                  onChangeText={edited(setNote)}
                  placeholder="Take with food, water…"
                  multiline
                />
              </Animated.View>

              {error ? (
                <Animated.Text
                  entering={fieldIn}
                  exiting={fieldOut}
                  layout={layout}
                  accessibilityLiveRegion="polite"
                  accessibilityRole="alert"
                  style={{ fontFamily: font.regular, fontSize: 13, color: color.danger }}
                >
                  {error}
                </Animated.Text>
              ) : null}

              <Animated.View layout={layout}>
                <Button onPress={onSave} loading={saving} haptic={null} style={{ marginTop: 8 }}>
                  Save changes
                </Button>
              </Animated.View>

              <Animated.View layout={layout}>
                <Button
                  variant="danger"
                  onPress={() => {
                    // Deleting pops this screen; that isn't "leaving edits".
                    leaveOnPurpose();
                    router.push(`/delete-medication?id=${med.id}&name=${encodeURIComponent(med.name)}` as never);
                  }}
                  leftIcon={<Icon name="Trash2" size={18} color={color.danger} />}
                  style={{ marginTop: 4 }}
                >
                  {supplement ? "Delete supplement" : "Delete medication"}
                </Button>
              </Animated.View>
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LightBackground>
  );
}
