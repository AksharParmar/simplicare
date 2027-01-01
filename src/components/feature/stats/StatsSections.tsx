// The cards on the Streak & stats screen. Numbers are informational only:
// no targets, no advice. Every stat reads as one sentence to screen readers.
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { color, font } from "../../../theme/tokens";
import { KIND_ICON, KIND_TINT } from "../../../utils/item-kind";
import { Icon, type IconName } from "../../primitives/Icon";
import { SectionLabel } from "../../primitives/SectionLabel";
import {
  type AsNeededStat,
  type CourseStat,
  type ItemStat,
  lastLoggedPhrase,
  plural,
  PRN_WINDOW_DAYS,
  type SupplementStats,
  WINDOW_DAYS,
} from "./compute";
import { DayStrip, stripSummary } from "./DayStrip";

const tabular = { fontVariant: ["tabular-nums" as const] };

export function StatsSection({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <View>
      <SectionLabel
        leftIcon={<Icon name={icon} size={14} color={color.gray} strokeWidth={1.75} />}
        style={{ paddingTop: 28 }}
      >
        {title}
      </SectionLabel>
      {children}
    </View>
  );
}

// ── Supplements: consistency, never "missed" ──

export function SupplementCard({ stats }: { stats: SupplementStats }) {
  const { daysTaken, daysScheduled } = stats;
  const sentence =
    daysScheduled === 0
      ? "Nothing due yet"
      : daysScheduled >= WINDOW_DAYS
        ? `Taken on ${daysTaken} of the last ${WINDOW_DAYS} days`
        : `Taken on ${daysTaken} of ${plural(daysScheduled, "scheduled day")} in the last ${WINDOW_DAYS}`;
  return (
    <View style={[styles.card, { padding: 18, backgroundColor: color.surface }]}>
      <View
        accessible
        accessibilityLabel={`Supplements, ${sentence.toLowerCase()}`}
        style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 10 }}
      >
        <Text style={[styles.hero, tabular, { color: color.honey }]}>
          {daysScheduled === 0 ? (
            "–"
          ) : (
            <>
              {daysTaken}
              <Text style={[styles.heroUnit, { color: color.honey }]}> {daysTaken === 1 ? "day" : "days"}</Text>
            </>
          )}
        </Text>
        <Text style={styles.caption}>{sentence}</Text>
      </View>
      <DayStrip days={stats.strip} tone="supplement" label={`Supplements. ${stripSummary(stats.strip, "supplement")}`} />
    </View>
  );
}

// ── Courses ──

export function CourseList({ courses }: { courses: CourseStat[] }) {
  return (
    <View style={[styles.card, { paddingHorizontal: 16 }]}>
      {courses.map(({ med, progress, taken, scheduled }, i) => {
        const tint = KIND_TINT[med.kind];
        const where = progress.done ? "Finished" : `Day ${progress.day} of ${progress.total}`;
        const doses = scheduled ? `${taken} of ${plural(scheduled, "dose")} taken` : "No doses due yet";
        return (
          <View
            key={med.id}
            accessible
            accessibilityLabel={`${med.name} course, ${where.toLowerCase()}, ${doses.toLowerCase()}`}
            style={[styles.row, i > 0 && styles.divider]}
          >
            <KindDot kind={med.kind} icon={progress.done ? "Check" : "Calendar"} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.rowHead}>
                <Text style={styles.name}>{med.name}</Text>
                <Text style={[styles.value, tabular, { color: tint.fg, fontSize: 14 }]}>{where}</Text>
              </View>
              <Bar fraction={progress.done ? 1 : progress.day / progress.total} fg={tint.fg} bg={tint.bg} />
              <Text style={[styles.meta, tabular]}>{doses}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ── As needed: a log, nothing more ──

export function AsNeededList({ items }: { items: AsNeededStat[] }) {
  return (
    <View style={[styles.card, { paddingHorizontal: 16 }]}>
      {items.map(({ med, recentCount, last }, i) => {
        const count = `Logged ${plural(recentCount, "time")} in the last ${PRN_WINDOW_DAYS} days`;
        const lastLine = last ? `Last logged ${lastLoggedPhrase(last.date, last.time)}` : "Not logged yet";
        return (
          <View
            key={med.id}
            accessible
            accessibilityLabel={`${med.name}, as needed. ${count}. ${lastLine}.`}
            style={[styles.row, i > 0 && styles.divider]}
          >
            <KindDot kind={med.kind} icon="Clock" />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.name}>{med.name}</Text>
              <Text style={[styles.meta, tabular, { color: color.ink }]}>{count}</Text>
              <Text style={[styles.meta, tabular]}>{lastLine}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ── Bits ──

function KindDot({ kind, icon }: { kind: ItemStat["med"]["kind"]; icon?: IconName }) {
  const tint = KIND_TINT[kind];
  return (
    <View style={[styles.dot, { backgroundColor: tint.bg }]}>
      <Icon name={icon ?? KIND_ICON[kind]} size={16} color={tint.fg} strokeWidth={1.9} />
    </View>
  );
}

function Bar({ fraction, fg, bg }: { fraction: number; fg: string; bg: string }) {
  const pct = Math.max(0, Math.min(1, fraction)) * 100;
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: bg, overflow: "hidden" }}>
      <View style={{ width: `${pct}%`, height: "100%", borderRadius: 3, backgroundColor: fg }} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.hairline,
    borderRadius: 22,
    shadowColor: color.forest,
    shadowOpacity: 0.04,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  hero: { fontFamily: font.serif, fontSize: 48, lineHeight: 54, color: color.forest },
  heroUnit: { fontFamily: font.serif, fontSize: 24 },
  caption: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: color.gray, flexShrink: 1 },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 },
  tile: {
    flexGrow: 1,
    flexBasis: 130,
    padding: 12,
    borderRadius: 16,
    backgroundColor: color.pale,
    gap: 4,
  },
  tileLabel: { fontFamily: font.medium, fontSize: 12, color: color.forest },
  tileValue: { fontFamily: font.serif, fontSize: 30, lineHeight: 34, color: color.forest },
  tileUnit: { fontFamily: font.regular, fontSize: 13, color: color.forest },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 14 },
  divider: { borderTopWidth: 1, borderTopColor: "rgba(0,0,0,0.06)" },
  rowHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: 8 },
  name: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: color.ink, flexShrink: 1 },
  value: { fontFamily: font.medium, fontSize: 16, lineHeight: 21 },
  meta: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: color.gray },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", marginTop: 1 },
});
