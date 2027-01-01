// Correcting a day that's already over: which of its doses were taken, and
// what to save when one is checked or unchecked. Pure, so it's tested in Node.
import type { Dose } from "./api/medications";

export type PastDose = Dose & { taken: boolean };
// No time means the record for the whole day, which older versions saved.
export type DoseWrite = { time?: string; taken: boolean };

// `done` maps a med to the times recorded as taken that day ("*" for a whole
// day; see `indexTaken`). A record whose time no longer matches a dose, because
// the schedule was edited later, stands for the med's first unmatched dose, so
// the boxes agree with the day's tally.
export function pastDoses(doses: Dose[], done?: Map<string, Set<string>>): PastDose[] {
  const spare = new Map<string, number>();
  for (const [medId, times] of done ?? []) {
    const own = doses.filter((d) => d.med.id === medId).map((d) => d.timeHHmm);
    spare.set(medId, [...times].filter((t) => t !== "*" && !own.includes(t)).length);
  }
  return doses.map((d) => {
    const times = done?.get(d.med.id);
    if (times?.has("*") || times?.has(d.timeHHmm)) return { ...d, taken: true };
    const left = spare.get(d.med.id) ?? 0;
    if (left) spare.set(d.med.id, left - 1);
    return { ...d, taken: left > 0 };
  });
}

// What to save, in order, so that `dose` flips and nothing else does. Unchecking
// leaves the med with one record per dose still taken, at that dose's own time:
// an old or whole-day record left behind would check a box again.
export function writesFor(dose: PastDose, day: PastDose[], done?: Map<string, Set<string>>): DoseWrite[] {
  if (!dose.taken) return [{ time: dose.timeHHmm, taken: true }];
  const times = done?.get(dose.med.id) ?? new Set<string>();
  const keep = day.filter((d) => d.med.id === dose.med.id && d.key !== dose.key && d.taken).map((d) => d.timeHHmm);
  return [
    ...(times.has("*") ? [{ taken: false }] : []),
    ...[...times].filter((t) => t !== "*" && !keep.includes(t)).map((time) => ({ time, taken: false })),
    ...keep.filter((t) => !times.has(t)).map((time) => ({ time, taken: true })),
  ];
}
