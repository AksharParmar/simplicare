// Streaks and adherence stats, built on the same per-day rules as Home's week
// strip and the adherence calendar (see `tallyDay` / `outcomeOf`), so every
// screen agrees on what a "taken" or "missed" day is.
import type { Dayjs } from "dayjs";
import {
  type DayOutcome,
  type DayTally,
  earliestCreatedDay,
  expandDosesForDate,
  type Medication,
  outcomeOf,
  type TakenIndex,
  tallyDay,
} from "./medications";

// How far back stats look. Never further than the first med's creation.
export const STATS_LOOKBACK_DAYS = 365;

export type StatsRange = 7 | 30 | 90;

// "pending" is today while doses are still to come: not on track yet, but
// not missed either, so it neither extends nor breaks a streak.
export type DayStatOutcome = DayOutcome | "pending";

export type DayStat = {
  date: Dayjs;
  // Today counts only doses already due (or taken early), so the morning
  // doesn't read as a run of misses before the evening dose is even due.
  scheduled: number;
  taken: number;
  outcome: DayStatOutcome;
};

// First day stats cover: the first med's creation day, capped at the lookback.
// `capped` is true when history goes back further than that (or can't be
// dated), so "best streak" is only the best within the lookback.
export function statsWindow(meds: Medication[], today: Dayjs): { from: Dayjs; capped: boolean } {
  const limit = today.subtract(STATS_LOOKBACK_DAYS - 1, "day");
  const earliest = earliestCreatedDay(meds);
  if (earliest && !earliest.isBefore(limit)) return { from: earliest, capped: false };
  return { from: limit, capped: true };
}

// Today's doses that are due by `nowHHmm`, plus any taken ahead of time.
function tallyTodaySoFar(meds: Medication[], today: Dayjs, index: TakenIndex, nowHHmm: string): DayTally {
  const perMed = index.get(today.format("YYYY-MM-DD"));
  let scheduled = 0;
  let taken = 0;
  for (const d of expandDosesForDate(meds, today)) {
    const done = perMed?.get(d.med.id);
    const isTaken = Boolean(done && (done.has("*") || done.has(d.timeHHmm)));
    if (isTaken || d.timeHHmm <= nowHHmm) scheduled += 1;
    if (isTaken) taken += 1;
  }
  return { scheduled, taken };
}

// One entry per day from `from` through today, oldest first.
export function buildDayStats(
  meds: Medication[],
  index: TakenIndex,
  from: Dayjs,
  today: Dayjs,
  nowHHmm: string
): DayStat[] {
  const days: DayStat[] = [];
  for (let d = from.startOf("day"); d.isBefore(today, "day"); d = d.add(1, "day")) {
    const t = tallyDay(meds, d, index);
    days.push({ date: d, scheduled: t.scheduled, taken: Math.min(t.taken, t.scheduled), outcome: outcomeOf(t) });
  }
  const full = outcomeOf(tallyDay(meds, today, index));
  const soFar = tallyTodaySoFar(meds, today, index, nowHHmm);
  days.push({
    date: today,
    scheduled: soFar.scheduled,
    taken: soFar.taken,
    outcome: full === "missed" ? "pending" : full,
  });
  return days;
}

export type Streaks = {
  // Consecutive fully-taken days ending today (or yesterday while today is
  // still pending). Days with nothing due are skipped, not counted.
  current: number;
  best: number;
  todayOutcome: DayStatOutcome;
};

export function computeStreaks(days: DayStat[]): Streaks {
  let best = 0;
  let run = 0;
  for (const day of days) {
    if (day.outcome === "taken") {
      run += 1;
      if (run > best) best = run;
    } else if (day.outcome === "missed") {
      run = 0;
    }
  }
  // After the loop `run` is the run still open at the end: the current streak.
  return { current: run, best, todayOutcome: days[days.length - 1]?.outcome ?? "none" };
}

export type RangeSummary = {
  scheduled: number;
  taken: number;
  // null when nothing was due in the range.
  percent: number | null;
  daysOnTrack: number;
  // Days that are settled and had doses due (today only once it's on track).
  daysDue: number;
};

export function summarize(days: DayStat[]): RangeSummary {
  let scheduled = 0;
  let taken = 0;
  let daysOnTrack = 0;
  let daysDue = 0;
  for (const d of days) {
    scheduled += d.scheduled;
    taken += d.taken;
    if (d.outcome === "taken") daysOnTrack += 1;
    if (d.outcome === "taken" || d.outcome === "missed") daysDue += 1;
  }
  return {
    scheduled,
    taken,
    percent: scheduled ? Math.round((taken / scheduled) * 100) : null,
    daysOnTrack,
    daysDue,
  };
}

// The last `range` days (fewer if history is shorter).
export function lastDays(days: DayStat[], range: StatsRange): DayStat[] {
  return days.slice(Math.max(0, days.length - range));
}

export type Bar = {
  key: string;
  // First day the bar covers (a week's Sunday for weekly bars).
  start: Dayjs;
  scheduled: number;
  taken: number;
  // Holds today.
  current: boolean;
};

// Daily bars for 7 and 30 days; weekly (Sunday-first, like the calendar) for
// 90, where daily bars would be too thin to read.
export function toBars(days: DayStat[], range: StatsRange): Bar[] {
  const today = days[days.length - 1]?.date;
  const isToday = (d: Dayjs) => Boolean(today && d.isSame(today, "day"));
  if (range !== 90) {
    return days.map((d) => ({
      key: d.date.format("YYYY-MM-DD"),
      start: d.date,
      scheduled: d.scheduled,
      taken: d.taken,
      current: isToday(d.date),
    }));
  }
  const bars: Bar[] = [];
  for (const d of days) {
    const start = d.date.startOf("week");
    const key = start.format("YYYY-MM-DD");
    let bar = bars[bars.length - 1];
    if (!bar || bar.key !== key) {
      bar = { key, start, scheduled: 0, taken: 0, current: false };
      bars.push(bar);
    }
    bar.scheduled += d.scheduled;
    bar.taken += d.taken;
    if (isToday(d.date)) bar.current = true;
  }
  return bars;
}

export type MedStat = {
  med: Medication;
  scheduled: number;
  taken: number;
  percent: number | null;
};

// Per-medication doses taken over [from, today], lowest adherence first so
// the one that needs attention is on top. Meds with nothing due sort last.
export function medStats(
  meds: Medication[],
  index: TakenIndex,
  from: Dayjs,
  today: Dayjs,
  nowHHmm: string
): MedStat[] {
  const out = meds.map((med): MedStat => {
    let scheduled = 0;
    let taken = 0;
    for (let d = from.startOf("day"); d.isBefore(today, "day"); d = d.add(1, "day")) {
      const t = tallyDay([med], d, index);
      scheduled += t.scheduled;
      taken += Math.min(t.taken, t.scheduled);
    }
    const t = tallyTodaySoFar([med], today, index, nowHHmm);
    scheduled += t.scheduled;
    taken += t.taken;
    return { med, scheduled, taken, percent: scheduled ? Math.round((taken / scheduled) * 100) : null };
  });
  return out.sort((a, b) => {
    if (a.percent === null || b.percent === null) return a.percent === null ? (b.percent === null ? 0 : 1) : -1;
    return a.percent - b.percent || a.med.name.localeCompare(b.med.name);
  });
}
