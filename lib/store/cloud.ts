import { adherenceApi, medsApi, type MedicationDoc } from "../appwrite";
import type { CreateMedInput, RawAdherence, RawMed, Store } from "./types";

function fromDoc(d: MedicationDoc): RawMed {
  return {
    id: d.$id,
    userId: d.userId,
    name: d.name,
    // Optional since supplements can skip it; Appwrite returns null for "".
    dosage: d.dosage ?? "",
    frequency: d.frequency,
    timeHHmm: d.timeHHmm,
    times: d.times,
    timeOfDayISO: d.timeOfDayISO,
    note: d.note,
    notify: d.notify,
    kind: d.kind ?? undefined,
    asNeeded: d.asNeeded ?? undefined,
    endDate: d.endDate || undefined,
    weekdays: d.weekdays?.length ? d.weekdays : undefined,
    followUp: d.followUp ?? undefined,
    createdAt: d.createdAt ?? d.$createdAt,
  };
}

// The longest reads wait for a save, so one that hangs can't keep screens loading.
const MAX_SAVE_WAIT_MS = 5000;

export function createCloudStore(userId: string): Store {
  // Saves still on their way. Reads wait for them, so a screen opened right
  // after a dose is checked off doesn't show it as it was before.
  const saving = new Set<Promise<void>>();

  return {
    kind: "cloud",
    meds: {
      async list() {
        const docs = await medsApi.listMine(userId);
        return docs.map(fromDoc);
      },
      async get(id) {
        return fromDoc(await medsApi.get(id));
      },
      async create(input: CreateMedInput) {
        const doc = await medsApi.create({ userId, ...input });
        return fromDoc(doc);
      },
      async update(id, { endDate, ...patch }) {
        // "" clears an end date; Appwrite clears an optional field with null.
        const doc = await medsApi.update(id, endDate === undefined ? patch : { ...patch, endDate: endDate || null });
        return fromDoc(doc);
      },
      async remove(id) {
        await medsApi.remove(id);
      },
    },
    adherence: {
      async listForDate(date): Promise<RawAdherence[]> {
        await Promise.all(saving);
        const docs = await adherenceApi.listForDate(userId, date);
        return docs.map((d) => ({
          medId: d.medId,
          date: d.date,
          time: d.time,
          taken: d.taken,
          takenAtISO: d.takenAtISO,
        }));
      },
      async listForWindow(from, to) {
        await Promise.all(saving);
        const docs = await adherenceApi.listForWindow(userId, from, to);
        return docs.map((d) => ({
          medId: d.medId,
          date: d.date,
          time: d.time,
          taken: d.taken,
          takenAtISO: d.takenAtISO,
        }));
      },
      async setTaken(input) {
        const save = adherenceApi.setTaken({ userId, ...input });
        const settled: Promise<void> = new Promise<void>((resolve) => {
          save.then(() => resolve(), () => resolve());
          setTimeout(resolve, MAX_SAVE_WAIT_MS);
        }).then(() => void saving.delete(settled));
        saving.add(settled);
        await save;
      },
    },
  };
}
