import dayjs, { type Dayjs } from "dayjs";
import type { ItemKind, RawAdherence, RawMed } from "../store/types";
import { bucketForHHmm, type BucketKey, formatHHmmTo12h, intervalDaysOf } from "../../src/utils/time";

// UI-facing shape used by screens.
export type Medication = {
  id: string;
  name: string;
  dose: string;
  dosage: string;
  freq: string;
  time: string;
  timeHHmm: string;
  // Every dose time for the day (HH:mm, ascending). At least one entry.
  times: string[];
  // Set for interval meds ("every N days"); undefined means daily.
  intervalDays?: number;
  group: BucketKey;
  taken: boolean;
  note?: string;
  notify: boolean;
  kind: ItemKind;
  asNeeded: boolean;
  endDate?: string;
  // Set only when limited to some days of the week (0 = Sunday).
  weekdays?: number[];
  followUp: boolean;
  createdAt: string;
};

export function toMedication(raw: RawMed, taken: boolean): Medication {
  const hhmm =
    raw.timeHHmm ||
    (raw.timeOfDayISO ? dayjs(raw.timeOfDayISO).format("HH:mm") : "99:99");
  const times = raw.times?.length ? [...raw.times].sort((a, b) => a.localeCompare(b)) : [hhmm];
  return {
    id: raw.id,
    name: raw.name,
    dose: raw.dosage,
    dosage: raw.dosage,
    freq:
      raw.weekdays?.length && raw.weekdays.length < 7
        ? `${prettyFrequency(raw.frequency).replace(" daily", "")} · ${weekdayLabel(raw.weekdays)}`
        : prettyFrequency(raw.frequency),
    time: formatHHmmTo12h(times[0]),
    timeHHmm: times[0],
    times,
    intervalDays: intervalDaysOf(raw.frequency) ?? undefined,
    group: bucketForHHmm(times[0]),
    taken,
    note: raw.note,
    notify: raw.notify ?? true,
    kind: raw.kind ?? "medication",
    asNeeded: raw.asNeeded ?? raw.frequency === "prn",
    endDate: raw.endDate || undefined,
    weekdays: raw.weekdays?.length && raw.weekdays.length < 7 ? [...raw.weekdays].sort() : undefined,
    followUp: raw.followUp ?? false,
    createdAt: raw.createdAt,
  };
}

// A single dose occurrence: one med can yield several (one per time). Used by
// Home and the calendar to show/track each dose independently.
export type Dose = {
  key: string; // `${medId}@${timeHHmm}`, also the per-dose adherence identity
  med: Medication;
  timeHHmm: string;
  timeLabel: string;
  group: BucketKey;
};

export function doseKey(medId: string, timeHHmm: string): string {
  return `${medId}@${timeHHmm}`;
}

// One med's doses, built once per Medication object: day roll-ups expand the
// same meds for every day of a year, and the labels never change.
const dosesOf = new WeakMap<Medication, Dose[]>();

function medDoses(med: Medication): Dose[] {
  let doses = dosesOf.get(med);
  if (!doses) {
    doses = med.times.map((t) => ({
      key: doseKey(med.id, t),
      med,
      timeHHmm: t,
      timeLabel: formatHHmmTo12h(t),
      group: bucketForHHmm(t),
    }));
    dosesOf.set(med, doses);
  }
  return doses;
}

// Expand meds into individual doses, sorted by time of day. Dose objects are
// shared between calls, so treat them as read-only.
export function expandDoses(meds: Medication[]): Dose[] {
  const doses: Dose[] = [];
  for (const med of meds) doses.push(...medDoses(med));
  return doses.sort((a, b) => a.timeHHmm.localeCompare(b.timeHHmm));
}

// Doses that fall on a specific date. Drops interval meds not active that day.
export function expandDosesForDate(meds: Medication[], date: Dayjs): Dose[] {
  const day = dayKey(date);
  return expandDoses(meds.filter((m) => activeOn(m, day)));
}

export function prettyFrequency(freq: string): string {
  switch (freq) {
    case "once":
      return "Once daily";
    case "twice":
      return "Twice daily";
    case "thrice":
      return "3× daily";
    case "prn":
      return "As needed";
    case "every:7":
      return "Weekly";
    default: {
      const n = intervalDaysOf(freq);
      if (n) return `Every ${n} days`;
      return freq || "As needed";
    }
  }
}

// Start of the (local) day a med was created, or null when the record has no
// usable timestamp. Callers then treat it as having no lower bound.
export function createdDayOf(med: Medication): Dayjs | null {
  if (!med.createdAt) return null;
  const d = dayjs(med.createdAt);
  return d.isValid() ? d.startOf("day") : null;
}

// Earliest creation day across meds (null if none has one).
export function earliestCreatedDay(meds: Medication[]): Dayjs | null {
  let out: Dayjs | null = null;
  for (const m of meds) {
    const d = createdDayOf(m);
    if (d && (!out || d.isBefore(out))) out = d;
  }
  return out;
}

// A calendar day as plain numbers. Day roll-ups run a check per med per day
// over up to a year, and dayjs parsing and arithmetic there dominated the
// Stats screen's time on Hermes.
type DayKey = { ymd: string; num: number; weekday: number };

const DAY_MS = 86_400_000;

function ymdOf(y: number, m: number, d: number): string {
  return `${y}-${m < 9 ? "0" : ""}${m + 1}-${d < 10 ? "0" : ""}${d}`;
}

function dayKey(date: Dayjs): DayKey {
  const y = date.year();
  const m = date.month();
  const d = date.date();
  // Whole days since the epoch for this calendar date, so differences
  // between days never drift across DST changes.
  return { ymd: ymdOf(y, m, d), num: Date.UTC(y, m, d) / DAY_MS, weekday: date.day() };
}

function dayKeyOfNum(num: number): DayKey {
  const d = new Date(num * DAY_MS);
  return { ymd: ymdOf(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), num, weekday: d.getUTCDay() };
}

function todayKey(): DayKey {
  return dayKey(dayjs());
}

// What `activeOn` needs from a med, parsed once. Checked against the fields
// it came from, in case a Medication object is ever edited in place.
type Schedule = { createdAt: string; endDate?: string; created: number | null; end: number | null };
const schedules = new WeakMap<Medication, Schedule>();

function scheduleOf(med: Medication): Schedule {
  let s = schedules.get(med);
  if (!s || s.createdAt !== med.createdAt || s.endDate !== med.endDate) {
    const created = createdDayOf(med);
    const end = med.endDate ? dayjs(med.endDate) : null;
    s = {
      createdAt: med.createdAt,
      endDate: med.endDate,
      created: created ? dayKey(created).num : null,
      end: end?.isValid() ? dayKey(end).num : null,
    };
    schedules.set(med, s);
  }
  return s;
}

function activeOn(med: Medication, day: DayKey): boolean {
  // As-needed items are logged, never scheduled.
  if (med.asNeeded) return false;
  const { created, end } = scheduleOf(med);
  if (created !== null && day.num < created) return false;
  if (end !== null && day.num > end) return false;
  if (med.weekdays && !med.weekdays.includes(day.weekday)) return false;
  if (!med.intervalDays) return true;
  const diff = day.num - (created ?? todayKey().num);
  return diff >= 0 && diff % med.intervalDays === 0;
}

// Whether a med has doses on a given date. Nothing is scheduled before the
// day it was created; after that daily meds are always active and interval
// meds fall every N days, anchored (day 0) on the creation date.
export function isActiveOn(med: Medication, date: Dayjs): boolean {
  return activeOn(med, dayKey(date));
}

// ── Day roll-ups (Home's week strip, the adherence calendar, med detail) ──

// Taken records grouped by date, then by med: the set of dose times taken.
// A legacy whole-day record (no time) is stored as "*" and covers every dose.
export type TakenIndex = Map<string, Map<string, Set<string>>>;

export function indexTaken(records: RawAdherence[]): TakenIndex {
  const index: TakenIndex = new Map();
  for (const r of records) {
    if (!r.taken) continue;
    const perMed = index.get(r.date) ?? new Map<string, Set<string>>();
    index.set(r.date, perMed);
    const times = perMed.get(r.medId) ?? new Set<string>();
    perMed.set(r.medId, times);
    times.add(r.time ?? "*");
  }
  return index;
}

export type DayTally = { scheduled: number; taken: number };

// How many doses were scheduled on a date (respecting creation dates and
// intervals) and how many of those were taken. Today matches doses by exact
// time, like Home's checkboxes. Past days count a med's taken records up to
// its scheduled count instead, so editing a dose time later doesn't turn
// history into "missed" (pastDoses in lib/past-day.ts shows them the same way).
export function tallyDay(meds: Medication[], date: Dayjs, index: TakenIndex): DayTally {
  return tallyKey(meds, dayKey(date), index, todayKey().ymd);
}

export type DatedTally = DayTally & { ymd: string };

// `tallyDay` for every day from `from` through `to` (inclusive), oldest first;
// empty when `to` is before `from`.
export function tallyDays(meds: Medication[], from: Dayjs, to: Dayjs, index: TakenIndex): DatedTally[] {
  const out: DatedTally[] = [];
  const today = todayKey().ymd;
  const last = dayKey(to).num;
  for (let n = dayKey(from).num; n <= last; n++) {
    const day = dayKeyOfNum(n);
    out.push({ ...tallyKey(meds, day, index, today), ymd: day.ymd });
  }
  return out;
}

function tallyKey(meds: Medication[], day: DayKey, index: TakenIndex, todayYMD: string): DayTally {
  const perMed = index.get(day.ymd);
  // Doses per med id (an id could in theory repeat; it's counted as one med).
  const scheduledByMed = new Map<string, string[]>();
  let scheduled = 0;
  for (const med of meds) {
    if (!activeOn(med, day)) continue;
    scheduled += med.times.length;
    if (!perMed) continue;
    const list = scheduledByMed.get(med.id);
    scheduledByMed.set(med.id, list ? [...list, ...med.times] : med.times);
  }
  if (!perMed) return { scheduled, taken: 0 };
  const exact = day.ymd === todayYMD;
  let taken = 0;
  for (const [medId, times] of scheduledByMed) {
    const done = perMed.get(medId);
    if (!done) continue;
    if (done.has("*")) taken += times.length;
    else if (exact) taken += times.filter((t) => done.has(t)).length;
    else taken += Math.min(times.length, done.size);
  }
  return { scheduled, taken };
}

// A day is "taken" once every scheduled dose is taken, "missed" if some were
// scheduled and not all taken, and "none" if nothing was scheduled (before
// the med existed, or an interval med's off day). Callers decide how to show
// today while doses are still pending, and future days.
export type DayOutcome = "taken" | "missed" | "none";

export function outcomeOf(t: DayTally): DayOutcome {
  if (t.scheduled === 0) return "none";
  return t.taken >= t.scheduled ? "taken" : "missed";
}

export function sortByTime(meds: Medication[]): Medication[] {
  return [...meds].sort((a, b) => a.timeHHmm.localeCompare(b.timeHHmm));
}

// ── Courses (an item with an end date) ──

export type CourseProgress = { day: number; total: number; daysLeft: number; done: boolean };

// "Day 3 of 7" for a course, counted from the day it was added. Null for
// open-ended items.
export function courseProgress(med: Medication, on: Dayjs = dayjs()): CourseProgress | null {
  if (!med.endDate) return null;
  const start = createdDayOf(med) ?? on.startOf("day");
  const end = dayjs(med.endDate).startOf("day");
  const total = end.diff(start, "day") + 1;
  const day = on.startOf("day").diff(start, "day") + 1;
  return { day: Math.min(Math.max(day, 1), total), total, daysLeft: Math.max(end.diff(on.startOf("day"), "day"), 0), done: on.startOf("day").isAfter(end) };
}

// End date for a course of `days` days starting today (inclusive).
export function endDateForDays(days: number, from: Dayjs = dayjs()): string {
  return from.startOf("day").add(days - 1, "day").format("YYYY-MM-DD");
}

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// "Mon, Wed, Fri" / "Weekdays" / "Weekends".
export function weekdayLabel(days: number[]): string {
  const set = [...new Set(days)].sort();
  const key = set.join(",");
  if (key === "1,2,3,4,5") return "Weekdays";
  if (key === "0,6") return "Weekends";
  if (set.length === 1) return `${WEEKDAY_SHORT[set[0]]}s`;
  return set.map((d) => WEEKDAY_SHORT[d]).join(", ");
}
