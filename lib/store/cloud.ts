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
// The most times one read is repeated because doses keep being checked off.
const MAX_READS = 5;

export function createCloudStore(userId: string): Store {
  // Saves still on their way, and how many have gone through. Reads wait for
  // the first and go again while the second moves, so a screen opened around the
  // time a dose is checked off doesn't show it as it was before.
  const saving = new Set<Promise<void>>();
  let saved = 0;

  async function readAroundSaves<T>(read: () => Promise<T>): Promise<T> {
    for (let reads = 1; ; reads++) {
      await Promise.all(saving);
      const before = saved;
      const rows = await read();
      await Promise.all(saving);
      if (saved === before || reads === MAX_READS) return rows;
    }
  }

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
        const docs = await readAroundSaves(() => adherenceApi.listForDate(userId, date));
        return docs.map((d) => ({
          medId: d.medId,
          date: d.date,
          time: d.time,
          taken: d.taken,
          takenAtISO: d.takenAtISO,
        }));
      },
      async listForWindow(from, to) {
        const docs = await readAroundSaves(() => adherenceApi.listForWindow(userId, from, to));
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
          save.then(() => void saved++).then(() => resolve(), () => resolve());
          setTimeout(resolve, MAX_SAVE_WAIT_MS);
        }).then(() => void saving.delete(settled));
        saving.add(settled);
        await save;
      },
    },
  };
}
