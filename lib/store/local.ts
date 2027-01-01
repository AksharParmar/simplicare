import { storage } from "../../src/utils/storage";
import type { CreateMedInput, RawAdherence, RawMed, Store } from "./types";

const KEY_MEDS = "meds:local";
// Adherence is stored one month per key, so checking a dose re-encrypts that
// month rather than the whole history (encryption runs in JS and its cost
// grows with the value). `KEY_ADHERENCE_LEGACY` is the old single-value
// format, moved into the months whenever it's found. That is usually once, but
// an older build installed over a newer one starts writing it again.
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

async function readMonth(month: string): Promise<AdherenceMap> {
  return storage.getStrict<AdherenceMap>(monthKey(month), {});
}

// The single-value history, or null when there is none to move.
async function readLegacy(): Promise<AdherenceMap | null> {
  const [months, legacy] = await Promise.all([
    storage.getStrict<string[] | null>(KEY_ADHERENCE_MONTHS, null),
    storage.get<AdherenceMap | null>(KEY_ADHERENCE_LEGACY, null),
  ]);
  if (months || legacy) return legacy;
  // Without months it may be the whole history, so an unreadable value has to
  // fail here rather than look like an empty one.
  return storage.getStrict<AdherenceMap | null>(KEY_ADHERENCE_LEGACY, null);
}

// The months that need writing to take in the single value, or null when there
// is none. An older build can't see the months, so whatever it wrote is newer
// than what they hold for the same dose.
async function mergeLegacy(): Promise<Map<string, AdherenceMap> | null> {
  const legacy = await readLegacy();
  if (!legacy) return null;
  // Months without an index are left from a move that was cut short, and the
  // single value still has everything in them.
  const indexed = await storage.getStrict<string[] | null>(KEY_ADHERENCE_MONTHS, null);
  const merged = new Map<string, AdherenceMap>();
  for (const [date, perMed] of Object.entries(legacy)) {
    const month = date.slice(0, 7);
    let map = merged.get(month);
    if (!map) {
      map = indexed ? { ...(await readMonth(month)) } : {};
      merged.set(month, map);
    }
    map[date] = { ...map[date], ...perMed };
  }
  return merged;
}

// Safe to interrupt, and safe if a write fails (a full disk): the single value
// goes last, and while it's there the next read or change starts over.
async function saveMerged(merged: Map<string, AdherenceMap>): Promise<void> {
  const months = await storage.getStrict<string[]>(KEY_ADHERENCE_MONTHS, []);
  await Promise.all([...merged].map(([month, map]) => storage.setStrict(monthKey(month), map)));
  await storage.setStrict(KEY_ADHERENCE_MONTHS, [...new Set([...months, ...merged.keys()])].sort());
  await storage.removeStrict(KEY_ADHERENCE_LEGACY);
}

// Months ("YYYY-MM") that have a stored adherence value, oldest first. For
// changes, so call it under `exclusive`: it throws when the single value can't
// be moved, because moving it later would undo the change.
async function readMonths(): Promise<string[]> {
  const merged = await mergeLegacy();
  if (merged) await saveMerged(merged);
  return storage.getStrict<string[]>(KEY_ADHERENCE_MONTHS, []);
}

type History = { months: string[]; read: (month: string) => Promise<AdherenceMap> };

// The same for reads, which still see everything when the move can't be saved.
async function openHistory(): Promise<History> {
  const unsaved = (await readLegacy()) && (await exclusive(async () => {
    const merged = await mergeLegacy();
    return merged && saveMerged(merged).then(() => null, () => merged);
  }));
  const months = await storage.getStrict<string[]>(KEY_ADHERENCE_MONTHS, []);
  if (!unsaved) return { months, read: readMonth };
  return {
    months: [...new Set([...months, ...unsaved.keys()])].sort(),
    read: async (month) => unsaved.get(month) ?? readMonth(month),
  };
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
    const months = await storage.getStrict<string[]>(KEY_ADHERENCE_MONTHS, []);
    const merged = await mergeLegacy();
    await Promise.all([...months, ...(merged?.keys() ?? [])].map((m) => storage.remove(monthKey(m))));
    await storage.remove(KEY_ADHERENCE_LEGACY);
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
        // First, so a history that can't be changed fails before the med is gone.
        const months = await readMonths();
        await writeMeds(all.filter((m) => m.id !== id));
        // Also drop adherence records for that med (per-dose and legacy keys).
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
        const { read } = await openHistory();
        const out: RawAdherence[] = [];
        toRecords(await read(date.slice(0, 7)), date, date, out);
        return out;
      },
      async listForWindow(from, to) {
        const { months, read } = await openHistory();
        const maps = await Promise.all(
          months.filter((m) => m >= from.slice(0, 7) && m <= to.slice(0, 7)).map(read)
        );
        const out: RawAdherence[] = [];
        for (const map of maps) toRecords(map, from, to, out);
        return out;
      },
      setTaken: ({ medId, date, time, taken }) => exclusive(async () => {
        const month = date.slice(0, 7);
        const months = await readMonths();
        const map = await readMonth(month);
        const day = { ...(map[date] ?? {}) };
        day[adhKey(medId, time)] = { taken, takenAtISO: taken ? new Date().toISOString() : undefined };
        await writeMonth(month, { ...map, [date]: day }, months);
      }),
    },
  };
}
