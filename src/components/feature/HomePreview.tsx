// A live, scaled-down render of the Home screen with sample data, shown on the
// welcome screen so a new user sees the app before committing to anything.
// Built from the real Home components (not a screenshot) so it always matches
// the current design and stays crisp at any size.
import dayjs from "dayjs";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import { color, font, track } from "../../theme/tokens";
import { Icon } from "../primitives/Icon";
import { SectionLabel } from "../primitives/SectionLabel";
import { Wordmark } from "../primitives/Wordmark";
import { AdherenceStrip, type DayState } from "./AdherenceStrip";
import { MedRow } from "./MedRow";
import { NextDoseCard } from "./NextDoseCard";

// The preview is laid out at this logical size, then scaled to fit its box.
const BASE_W = 360;
const BASE_H = 640;

const noop = () => {};

// A plausible "taken at" time this morning for the sample rows.
function sampleTaken(h: number, m: number): string {
  return dayjs().hour(h).minute(m).toISOString();
}

function weekStates(): { states: DayState[]; todayIdx: number } {
  const todayIdx = dayjs().day();
  const states = Array.from({ length: 7 }, (_, i): DayState =>
    i < todayIdx ? "taken" : i === todayIdx ? "today" : "upcoming"
  );
  return { states, todayIdx };
}

function Screen() {
  const { states, todayIdx } = weekStates();
  return (
    <View style={{ width: BASE_W, height: BASE_H, backgroundColor: color.screen }}>
      <LinearGradient
        colors={["rgba(225,245,238,0.9)", "rgba(225,245,238,0)"]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 0.55 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={{ paddingHorizontal: 20, paddingTop: 26 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Wordmark size={22} />
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: color.pale,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="User" size={16} color={color.forest} />
          </View>
        </View>

        <Text
          style={{
            fontFamily: font.serif,
            fontSize: 34,
            color: color.ink,
            lineHeight: 38,
            letterSpacing: track(34),
            marginTop: 24,
          }}
        >
          {dayjs().format("dddd, MMMM D")}
        </Text>
        <Text style={{ fontFamily: font.regular, fontSize: 15, color: color.textSecondary, marginTop: 4, marginBottom: 20 }}>
          2 of 3 doses taken
        </Text>

        <NextDoseCard name="Atorvastatin" dose="20 mg" time="8:00 PM" onTake={noop} />

        <SectionLabel
          leftIcon={<Icon name="Sun" size={14} color={color.gray} strokeWidth={1.75} />}
          style={{ paddingTop: 24 }}
        >
          Morning
        </SectionLabel>
        <View style={styles.card}>
          <MedRow name="Metformin" timeLabel="8:00 AM" dose="500 mg" taken takenAtISO={sampleTaken(8, 4)} first onToggle={noop} />
          <MedRow name="Vitamin D" timeLabel="8:00 AM" dose="1000 IU" taken takenAtISO={sampleTaken(8, 6)} onToggle={noop} />
        </View>
        <AdherenceStrip percent={96} streakDays={12} weekStates={states} todayIdx={todayIdx} />
      </View>
    </View>
  );
}

export function HomePreview({ style }: { style?: ViewStyle }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const scale = box ? Math.min(box.w / BASE_W, box.h / BASE_H) : 0;

  return (
    <View
      style={[{ flex: 1, alignItems: "center", justifyContent: "center" }, style]}
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      pointerEvents="none"
      accessible
      accessibilityRole="image"
      accessibilityLabel="Preview of the SimpliCare home screen: today's doses, a 12-day streak, and your next dose."
    >
      {scale > 0 ? (
        <View
          style={{
            width: BASE_W * scale,
            height: BASE_H * scale,
            borderRadius: 34 * scale,
            borderWidth: 1,
            borderColor: color.whiteAlpha.a25,
            overflow: "hidden",
            backgroundColor: color.screen,
          }}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <View style={{ transform: [{ scale }], transformOrigin: "top left" }}>
            <Screen />
          </View>
          {/* Lets the lower rows trail off rather than end on a hard crop. */}
          <LinearGradient
            colors={["rgba(245,245,245,0)", color.screen]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "28%" }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.hairline,
    borderRadius: 22,
    paddingHorizontal: 16,
  },
});
