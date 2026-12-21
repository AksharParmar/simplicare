import { useState } from "react";
import { Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { color, font } from "../../theme/tokens";
import { layoutSpring } from "../../theme/motion";
import { haptic } from "../../utils/haptics";
import { nextFreeTime } from "../../utils/time";
import { Icon } from "../primitives/Icon";
import type { Freq } from "./FrequencyPicker";
import { TimePicker } from "./TimePicker";
import { Tappable } from "../primitives/Tappable";

type Props = {
  freq: Freq;
  times: string[];
  onChange: (times: string[]) => void;
};

const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"];
const MAX_TIMES = 8;

// Rows fade in/out while the rows below glide into place.
const rowLayout = layoutSpring();

function labelFor(i: number, count: number): string {
  if (count <= 1) return "Time";
  return `${ORDINALS[i] ?? `${i + 1}th`} dose`;
}

export function DoseTimes({ freq, times, onChange }: Props) {
  // Only one picker is expanded at a time (iOS wheels are tall). Remembering
  // the count it was opened at closes it whenever doses are added/removed.
  const [opened, setOpened] = useState<{ i: number; count: number } | null>(null);
  const openIndex = opened && opened.count === times.length ? opened.i : null;
  const setOpenIndex = (i: number | null) =>
    setOpened(i === null ? null : { i, count: times.length });

  const setAt = (i: number, v: string) => {
    const next = [...times];
    next[i] = v;
    onChange(next);
  };
  const add = () => {
    if (times.length >= MAX_TIMES) return;
    haptic.light();
    // Next free slot after the latest dose, never a time that's already set.
    onChange([...times, nextFreeTime(times)]);
    setOpenIndex(null);
  };
  const removeAt = (i: number) => {
    haptic.light();
    onChange(times.filter((_, idx) => idx !== i));
    setOpenIndex(null);
  };

  const variable = freq === "custom" || freq === "everyX";
  const canRemove = variable && times.length > 1;
  const canAdd = variable && times.length < MAX_TIMES;

  return (
    <View style={{ gap: 12 }}>
      {times.map((t, i) => (
        <Animated.View
          key={i}
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(120)}
          layout={rowLayout}
        >
          {/* A single time is already labelled by the parent ("Time"). */}
          {times.length > 1 ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 8,
              }}
            >
              <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }}>
                {labelFor(i, times.length)}
              </Text>
              {canRemove ? (
                <Tappable
                  dim
                  scaleTo={1}
                  onPress={() => removeAt(i)}
                  hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${labelFor(i, times.length)}`}
                  style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                >
                  <Icon name="X" size={14} color={color.danger} />
                  <Text style={{ fontFamily: font.medium, fontSize: 12, color: color.danger }}>Remove</Text>
                </Tappable>
              ) : null}
            </View>
          ) : null}
          <TimePicker
            value={t}
            onChange={(v) => setAt(i, v)}
            label={labelFor(i, times.length)}
            open={openIndex === i}
            onOpenChange={(o) => setOpenIndex(o ? i : null)}
          />
        </Animated.View>
      ))}

      {canAdd ? (
        <Animated.View layout={rowLayout} entering={FadeIn.duration(200)} exiting={FadeOut.duration(120)}>
          <Tappable
            onPress={add}
            accessibilityRole="button"
            accessibilityLabel="Add another dose time"
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              paddingVertical: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: color.inputBorder,
              borderStyle: "dashed",
            }}
          >
            <Icon name="Plus" size={16} color={color.accent} />
            <Text style={{ fontFamily: font.medium, fontSize: 14, color: color.accent }}>Add another time</Text>
          </Tappable>
        </Animated.View>
      ) : null}
    </View>
  );
}
