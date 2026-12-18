import dayjs from "dayjs";

export type BucketKey = "Morning" | "Afternoon" | "Evening" | "Night";

export function bucketForHHmm(hhmm: string): BucketKey {
  const h = Number((hhmm || "99:99").split(":")[0]);
  if (h >= 5 && h <= 11) return "Morning";
  if (h >= 12 && h <= 16) return "Afternoon";
  if (h >= 17 && h <= 20) return "Evening";
  return "Night";
}

export function bucketIcon(b: BucketKey) {
  if (b === "Morning") return "Sun" as const;
  if (b === "Afternoon") return "Sun" as const;
  if (b === "Evening") return "Moon" as const;
  return "Moon" as const;
}

export function formatHHmmTo12h(hhmm: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return "--:--";
  const [hStr, m] = hhmm.split(":");
  const h = Number(hStr);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export function nextOccurrenceISO(hhmm: string): string | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm.trim())) return null;
  const [H, M] = hhmm.split(":").map(Number);
  const t = dayjs().hour(H).minute(M).second(0).millisecond(0);
  return (t.isAfter(dayjs()) ? t : t.add(1, "day")).toISOString();
}

// Interval meds are stored as `every:N` in the frequency field (no extra DB
// column). Returns N (>= 2) for an interval frequency, else null.
export function intervalDaysOf(freq: string): number | null {
  const m = /^every:(\d+)$/.exec(freq);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 2 ? n : null;
}

// Sensible default dose times per frequency — the user can edit each one.
export function defaultTimesForFreq(freq: string): string[] {
  switch (freq) {
    case "twice":
      return ["08:00", "20:00"];
    case "thrice":
      return ["08:00", "14:00", "20:00"];
    default:
      return ["08:00"]; // once / custom start with one
  }
}

// Reshape an existing times list to match a newly-chosen frequency, preserving
// the times the user already set where the counts overlap.
export function resizeTimesForFreq(times: string[], freq: string): string[] {
  const fixed = freq === "once" ? 1 : freq === "twice" ? 2 : freq === "thrice" ? 3 : null;
  const defaults = defaultTimesForFreq(freq);
  const out = times.length ? [...times] : [...defaults];
  if (fixed === null) return out; // custom: keep whatever count the user has
  while (out.length < fixed) out.push(defaults[out.length] ?? "12:00");
  out.length = fixed;
  return out;
}

export function todayLabel(): string {
  return dayjs().format("dddd, MMM D");
}

export function greetingFor(name?: string | null): string {
  const h = dayjs().hour();
  const base = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const trimmed = name?.trim();
  return trimmed ? `${base}, ${trimmed}.` : `${base}.`;
}
