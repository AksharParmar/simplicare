import { storage } from "../../src/utils/storage";
import type { CreateMedInput, RawAdherence, RawMed, Store } from "./types";

const KEY_MEDS = "meds:local";
const KEY_ADHERENCE = "adherence:local";

// Inner key is `${medId}|${time}` for per-dose records. Legacy keys without a
// "|" are plain medId (whole-day records) and still parse — time comes back undefined.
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

async function readMeds(): Promise<RawMed[]> {
  return storage.get<RawMed[]>(KEY_MEDS, []);
}

async function writeMeds(meds: RawMed[]): Promise<void> {
  await storage.set(KEY_MEDS, meds);
}

async function readAdherence(): Promise<AdherenceMap> {
  return storage.get<AdherenceMap>(KEY_ADHERENCE, {});
}

async function writeAdherence(map: AdherenceMap): Promise<void> {
  await storage.set(KEY_ADHERENCE, map);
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
      async create(input: CreateMedInput) {
        const all = await readMeds();
        const med: RawMed = {
          id: uid(),
          userId: "local",
          createdAt: new Date().toISOString(),
          ...input,
        };
        await writeMeds([med, ...all]);
        return med;
      },
      async update(id, patch) {
        const all = await readMeds();
        const idx = all.findIndex((m) => m.id === id);
        if (idx < 0) throw new Error("Medication not found.");
        const next = { ...all[idx], ...patch };
        const out = [...all];
        out[idx] = next;
        await writeMeds(out);
        return next;
      },
      async remove(id) {
        const all = await readMeds();
        const filtered = all.filter((m) => m.id !== id);
        await writeMeds(filtered);
        // also drop adherence records for that med (per-dose and legacy keys)
        const adh = await readAdherence();
        const next: AdherenceMap = {};
        for (const [date, perMed] of Object.entries(adh)) {
          const rest = Object.fromEntries(
            Object.entries(perMed).filter(([key]) => parseAdhKey(key).medId !== id)
          );
          if (Object.keys(rest).length) next[date] = rest;
        }
        await writeAdherence(next);
      },
    },
    adherence: {
      async listForDate(date): Promise<RawAdherence[]> {
        const adh = await readAdherence();
        const perMed = adh[date] ?? {};
        return Object.entries(perMed).map(([key, v]) => {
          const { medId, time } = parseAdhKey(key);
          return { medId, date, time, taken: v.taken, takenAtISO: v.takenAtISO };
        });
      },
      async listForWindow(from, to) {
        const adh = await readAdherence();
        const out: RawAdherence[] = [];
        for (const [date, perMed] of Object.entries(adh)) {
          if (date < from || date > to) continue;
          for (const [key, v] of Object.entries(perMed)) {
            const { medId, time } = parseAdhKey(key);
            out.push({ medId, date, time, taken: v.taken, takenAtISO: v.takenAtISO });
          }
        }
        return out;
      },
      async setTaken({ medId, date, time, taken }) {
        const adh = await readAdherence();
        const day = { ...(adh[date] ?? {}) };
        day[adhKey(medId, time)] = { taken, takenAtISO: taken ? new Date().toISOString() : undefined };
        const next: AdherenceMap = { ...adh, [date]: day };
        await writeAdherence(next);
      },
    },
  };
}
