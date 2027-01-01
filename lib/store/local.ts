import { storage } from "../../src/utils/storage";
import type { CreateMedInput, RawAdherence, RawMed, Store } from "./types";

const KEY_MEDS = "meds:local";
// Adherence is stored one month per key, so checking a dose re-encrypts that
// month rather than the whole history (encryption runs in JS and its cost
// grows with the value). `KEY_ADHERENCE_LEGACY` is the old single-value
// format, split into months the first time it's read.
const KEY_ADHERENCE_LEGACY = "adherence:local";
const KEY_ADHERENCE_MONTHS = "adherence:local:months";
const monthKey = (month: string) => `adherence:local:${month}`;

// Inner key is `${medId}|${time}` for per-dose records. Legacy keys without a
// "|" are plain medId (whole-day records) and still parse; time comes back undefined.
type AdherenceMap = Record<string, Record<string, { taken: boolean; takenAtISO?: string }>>;

function adhKey(medId: string, time?: string): string {
  return `${medId}|${time ?? ""}`;
}

function parseAdhKey(key: string): { medId: string; time?: string } {
  const i = key.indexOf("|");
  if (i < 0) return { medId: key };
  const time = key.slice(i + 1);
  return { medId: key.slice(0, i), time: time || undefined };
}

function uid(): string {
  return `med_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

// Every change is a read-modify-write, so changes run one at a time. Two
// doses checked together would otherwise both start from the same snapshot
// and the second write would drop the first.
let tail: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = tail.then(fn, fn);
  tail = run.catch(() => {});
  return run;
}

async function readMeds(): Promise<RawMed[]> {
  return storage.getStrict<RawMed[]>(KEY_MEDS, []);
}

async function writeMeds(meds: RawMed[]): Promise<void> {
  await storage.set(KEY_MEDS, meds);
}

let splitting: Promise<string[]> | null = null;

// Months ("YYYY-MM") that have a stored adherence value, oldest first.
async function readMonths(): Promise<string[]> {
  const months = await storage.getStrict<string[] | null>(KEY_ADHERENCE_MONTHS, null);
  if (months) return months;
  splitting ??= splitLegacy().finally(() => {
    splitting = null;
  });
  return splitting;
}

// One-time move from the single-value format. Safe to interrupt, and safe if a
// write fails (a full disk): the old value is cleared only once the months and
// their index are on disk, and until the index exists the split runs again.
async function splitLegacy(): Promise<string[]> {
  const legacy = await storage.getStrict<AdherenceMap>(KEY_ADHERENCE_LEGACY, {});
  const byMonth = new Map<string, AdherenceMap>();
  for (const [date, perMed] of Object.entries(legacy)) {
    const month = date.slice(0, 7);
    const map = byMonth.get(month) ?? {};
    map[date] = perMed;
    byMonth.set(month, map);
  }
  await Promise.all([...byMonth].map(([month, map]) => storage.setStrict(monthKey(month), map)));
  const months = [...byMonth.keys()].sort();
  await storage.setStrict(KEY_ADHERENCE_MONTHS, months);
  await storage.remove(KEY_ADHERENCE_LEGACY);
  return months;
}

async function readMonth(month: string): Promise<AdherenceMap> {
  return storage.getStrict<AdherenceMap>(monthKey(month), {});
}

async function writeMonth(month: string, map: AdherenceMap, months: string[]): Promise<void> {
  if (months.includes(month)) {
    await storage.set(monthKey(month), map);
    return;
  }
  // Value first, then the index that points at it.
  await storage.set(monthKey(month), map);
  await storage.set(KEY_ADHERENCE_MONTHS, [...months, month].sort());
}

function toRecords(map: AdherenceMap, from: string, to: string, out: RawAdherence[]): void {
  for (const [date, perMed] of Object.entries(map)) {
    if (date < from || date > to) continue;
    for (const [key, v] of Object.entries(perMed)) {
      const { medId, time } = parseAdhKey(key);
      out.push({ medId, date, time, taken: v.taken, takenAtISO: v.takenAtISO });
    }
  }
}

// Deletes every guest adherence record (after they've moved to an account).
export async function clearLocalAdherence(): Promise<void> {
  await exclusive(async () => {
    const months = await readMonths();
    await Promise.all(months.map((m) => storage.remove(monthKey(m))));
    await storage.set(KEY_ADHERENCE_MONTHS, []);
  });
}

export function createLocalStore(): Store {
  return {
    kind: "local",
    meds: {
      async list() {
        const all = await readMeds();
        return [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      },
      async get(id) {
        const all = await readMeds();
        const found = all.find((m) => m.id === id);
        if (!found) throw new Error("Medication not found.");
        return found;
      },
      create: (input: CreateMedInput) => exclusive(async () => {
        const all = await readMeds();
        const med: RawMed = {
          id: uid(),
          userId: "local",
          createdAt: new Date().toISOString(),
          ...input,
        };
        await writeMeds([med, ...all]);
        return med;
      }),
      update: (id, patch) => exclusive(async () => {
        const all = await readMeds();
        const idx = all.findIndex((m) => m.id === id);
        if (idx < 0) throw new Error("Medication not found.");
        const next = { ...all[idx], ...patch };
        const out = [...all];
        out[idx] = next;
        await writeMeds(out);
        return next;
      }),
      remove: (id) => exclusive(async () => {
        const all = await readMeds();
        await writeMeds(all.filter((m) => m.id !== id));
        // Also drop adherence records for that med (per-dose and legacy keys).
        const months = await readMonths();
        for (const month of months) {
          const map = await readMonth(month);
          let changed = false;
          const next: AdherenceMap = {};
          for (const [date, perMed] of Object.entries(map)) {
            const rest = Object.fromEntries(
              Object.entries(perMed).filter(([key]) => parseAdhKey(key).medId !== id)
            );
            if (Object.keys(rest).length !== Object.keys(perMed).length) changed = true;
            if (Object.keys(rest).length) next[date] = rest;
          }
          if (changed) await storage.set(monthKey(month), next);
        }
      }),
    },
    adherence: {
      async listForDate(date): Promise<RawAdherence[]> {
        await readMonths();
        const out: RawAdherence[] = [];
        toRecords(await readMonth(date.slice(0, 7)), date, date, out);
        return out;
      },
      async listForWindow(from, to) {
        const months = (await readMonths()).filter((m) => m >= from.slice(0, 7) && m <= to.slice(0, 7));
        const maps = await Promise.all(months.map(readMonth));
        const out: RawAdherence[] = [];
        for (const map of maps) toRecords(map, from, to, out);
        return out;
      },
      setTaken: ({ medId, date, time, taken }) => exclusive(async () => {
        const month = date.slice(0, 7);
        const months = await readMonths();
        const map = await readMonth(month);
        const day = { ...(map[date] ?? {}) };
        // The oldest whole-day records have no "|" in their key.
        if (!time) delete day[medId];
        day[adhKey(medId, time)] = { taken, takenAtISO: taken ? new Date().toISOString() : undefined };
        await writeMonth(month, { ...map, [date]: day }, months);
      }),
    },
  };
}
