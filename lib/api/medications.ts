import dayjs, { type Dayjs } from "dayjs";
import type { RawMed } from "../store/types";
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
    freq: prettyFrequency(raw.frequency),
    time: formatHHmmTo12h(times[0]),
    timeHHmm: times[0],
    times,
    intervalDays: intervalDaysOf(raw.frequency) ?? undefined,
    group: bucketForHHmm(times[0]),
    taken,
    note: raw.note,
    notify: raw.notify ?? true,
    createdAt: raw.createdAt,
  };
}

// A single dose occurrence — one med can yield several (one per time). Used by
// Home and the calendar to show/track each dose independently.
export type Dose = {
  key: string; // `${medId}@${timeHHmm}` — also the per-dose adherence identity
  med: Medication;
  timeHHmm: string;
  timeLabel: string;
  group: BucketKey;
};

export function doseKey(medId: string, timeHHmm: string): string {
  return `${medId}@${timeHHmm}`;
}

// Expand meds into individual doses, sorted by time of day.
export function expandDoses(meds: Medication[]): Dose[] {
  const doses: Dose[] = [];
  for (const med of meds) {
    for (const t of med.times) {
      doses.push({
        key: doseKey(med.id, t),
        med,
        timeHHmm: t,
        timeLabel: formatHHmmTo12h(t),
        group: bucketForHHmm(t),
      });
    }
  }
  return doses.sort((a, b) => a.timeHHmm.localeCompare(b.timeHHmm));
}

// Doses that fall on a specific date — drops interval meds not active that day.
export function expandDosesForDate(meds: Medication[], date: Dayjs): Dose[] {
  return expandDoses(meds.filter((m) => isActiveOn(m, date)));
}

export function prettyFrequency(freq: string): string {
  switch (freq) {
    case "once":
      return "Once daily";
    case "twice":
      return "Twice daily";
    case "thrice":
      return "3× daily";
    default: {
      const n = intervalDaysOf(freq);
      if (n) return `Every ${n} days`;
      return freq || "As needed";
    }
  }
}

// Whether an interval med falls on a given date. Daily meds are always active.
// The anchor (day 0 of the cycle) is the med's creation date.
export function isActiveOn(med: Medication, date: Dayjs): boolean {
  if (!med.intervalDays) return true;
  const anchor = dayjs(med.createdAt).startOf("day");
  const diff = date.startOf("day").diff(anchor, "day");
  return diff >= 0 && diff % med.intervalDays === 0;
}

export function sortByTime(meds: Medication[]): Medication[] {
  return [...meds].sort((a, b) => a.timeHHmm.localeCompare(b.timeHHmm));
}
