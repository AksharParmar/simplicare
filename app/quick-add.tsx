// Transparent '+' modal — manual add, as a floating bottom sheet.
import { BlurView } from "expo-blur";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../lib/auth-context";
import { scheduleMedReminder } from "../lib/notifications";
import { useStore } from "../lib/store";
import { DoseTimes } from "../src/components/feature/DoseTimes";
import { type Freq, FrequencyPicker } from "../src/components/feature/FrequencyPicker";
import { IntervalDaysField } from "../src/components/feature/IntervalDaysField";
import { AnimatedModal, type CloseModal, SheetGrabber } from "../src/components/layout/AnimatedModal";
import { Button } from "../src/components/primitives/Button";
import { Field } from "../src/components/primitives/Field";
import { Icon } from "../src/components/primitives/Icon";
import { color, font, shadow } from "../src/theme/tokens";
import { haptic } from "../src/utils/haptics";
import { nextOccurrenceISO, resizeTimesForFreq } from "../src/utils/time";

// Conditional fields fade in/out while the fields below glide to make room.
const layout = LinearTransition.springify().damping(24).stiffness(260);
const fieldIn = FadeIn.duration(200);
const fieldOut = FadeOut.duration(120);

export default function QuickAdd() {
  const insets = useSafeAreaInsets();
  const { height: windowH } = useWindowDimensions();
  const bottomGap = Math.max(insets.bottom, 12);
  // Keep the sheet clear of the status bar / Dynamic Island.
  const maxSheetH = windowH - insets.top - 12 - bottomGap;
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

  const fail = (msg: string) => {
    haptic.error();
    setError(msg);
  };

  const onSave = async (close: CloseModal) => {
    setError(null);
    if (!user) return fail("You must be signed in.");
    if (!name.trim() || !dose.trim()) return fail("Name and dosage are required.");
    if (freq === "custom" && !customFreq.trim()) return fail("Describe the custom frequency.");
    if (times.some((t) => nextOccurrenceISO(t) === null))
      return fail("Please set a valid time for each dose.");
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
      haptic.success();
      setSaving(false);
      close();
    } catch (e) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: unknown }).message)
          : "Failed to save.";
      fail(msg);
      setSaving(false);
    }
  };

  return (
    <AnimatedModal variant="sheet" locked={saving}>
      {({ close, dragGesture }) => (
        // KAV lifts the sheet above the keyboard (both platforms draw
        // edge-to-edge, so the keyboard overlaps rather than resizing).
        <KeyboardAvoidingView
          behavior="padding"
          pointerEvents="box-none"
        >
          <View
            style={[
              styles.card,
              shadow.glassLight,
              { marginBottom: bottomGap, maxHeight: maxSheetH },
            ]}
          >
            <BlurView intensity={80} tint="light" style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, styles.cardFill]} />

            <GestureDetector gesture={dragGesture}>
              <View>
                <SheetGrabber />
                <View style={styles.cardHeader}>
                  <Text style={styles.title}>Add a medication</Text>
                  <Pressable
                    onPress={() => close()}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                  >
                    <Icon name="X" size={22} color={color.gray} />
                  </Pressable>
                </View>
              </View>
            </GestureDetector>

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
                  <Animated.View entering={fieldIn} exiting={fieldOut} layout={layout}>
                    <Field
                      label="Custom frequency"
                      value={customFreq}
                      onChangeText={setCustomFreq}
                      placeholder="e.g. Every 8 hours"
                    />
                  </Animated.View>
                ) : null}

                {freq === "everyX" ? (
                  <Animated.View entering={fieldIn} exiting={fieldOut} layout={layout}>
                    <IntervalDaysField value={intervalDays} onChange={setIntervalDays} />
                  </Animated.View>
                ) : null}

                <Animated.View layout={layout}>
                  <Text style={styles.label}>{times.length > 1 ? "Times" : "Time"}</Text>
                  <DoseTimes freq={freq} times={times} onChange={setTimes} />
                </Animated.View>

                <Animated.View layout={layout}>
                  <Field
                    label="Special instructions"
                    value={note}
                    onChangeText={setNote}
                    placeholder="e.g. Take with food, avoid alcohol"
                    multiline
                    autoCapitalize="sentences"
                  />
                </Animated.View>

                {error ? (
                  <Animated.Text
                    entering={fieldIn}
                    layout={layout}
                    style={{ fontFamily: font.regular, fontSize: 13, color: color.danger }}
                  >
                    {error}
                  </Animated.Text>
                ) : null}

                <Animated.View layout={layout}>
                  <Button
                    onPress={() => onSave(close)}
                    loading={saving}
                    haptic={null}
                    style={{ marginTop: 4 }}
                  >
                    Add medication
                  </Button>
                </Animated.View>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      )}
    </AnimatedModal>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 10,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.85)",
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 22,
    overflow: "hidden",
  },
  cardFill: {
    backgroundColor: "rgba(255,255,255,0.88)",
    borderRadius: 30,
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
