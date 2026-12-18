import { adherenceApi, medsApi, type MedicationDoc } from "../appwrite";
import { storage } from "../../src/utils/storage";
import type { CreateMedInput, RawAdherence, RawMed, Store } from "./types";

// Mockup only: the Appwrite collection has no attributes for the new item
// fields yet (and rejects unknown ones), so for cloud items they're kept in an
// encrypted map on this device. The real build adds the attributes and drops this.
type Extras = Pick<RawMed, "kind" | "asNeeded" | "endDate" | "weekdays" | "followUp">;
const EXTRAS_KEY = "mockup.cloud-extras";
const readExtras = () => storage.get<Record<string, Extras>>(EXTRAS_KEY, {});
function splitExtras<T extends Partial<CreateMedInput>>({ kind, asNeeded, endDate, weekdays, followUp, ...rest }: T) {
  const extras: Extras = {};
  if (weekdays !== undefined) extras.weekdays = weekdays;
  if (followUp !== undefined) extras.followUp = followUp;
  if (kind !== undefined) extras.kind = kind;
  if (asNeeded !== undefined) extras.asNeeded = asNeeded;
  // "" clears an end date.
  if (endDate !== undefined) extras.endDate = endDate || undefined;
  return { extras, rest };
}
async function writeExtras(id: string, extras: Extras) {
  if (!Object.keys(extras).length) return;
  const all = await readExtras();
  await storage.set(EXTRAS_KEY, { ...all, [id]: { ...all[id], ...extras } });
}
const withExtras = (m: RawMed, all: Record<string, Extras>): RawMed => (all[m.id] ? { ...m, ...all[m.id] } : m);

function fromDoc(d: MedicationDoc): RawMed {
  return {
    id: d.$id,
    userId: d.userId,
    name: d.name,
    dosage: d.dosage,
    frequency: d.frequency,
    timeHHmm: d.timeHHmm,
    times: d.times,
    timeOfDayISO: d.timeOfDayISO,
    note: d.note,
    notify: d.notify,
    createdAt: d.createdAt ?? d.$createdAt,
  };
}

export function createCloudStore(userId: string): Store {
  return {
    kind: "cloud",
    meds: {
      async list() {
        const [docs, extras] = await Promise.all([medsApi.listMine(userId), readExtras()]);
        return docs.map((d) => withExtras(fromDoc(d), extras));
      },
      async get(id) {
        const [doc, extras] = await Promise.all([medsApi.get(id), readExtras()]);
        return withExtras(fromDoc(doc), extras);
      },
      async create(input: CreateMedInput) {
        const { extras, rest } = splitExtras(input);
        const doc = await medsApi.create({ userId, ...rest });
        await writeExtras(doc.$id, extras);
        return { ...fromDoc(doc), ...extras };
      },
      async update(id, patch) {
        const { extras, rest } = splitExtras(patch);
        const doc = await medsApi.update(id, rest);
        await writeExtras(id, extras);
        return withExtras(fromDoc(doc), await readExtras());
      },
      async remove(id) {
        await medsApi.remove(id);
      },
    },
    adherence: {
      async listForDate(date): Promise<RawAdherence[]> {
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
        await adherenceApi.setTaken({ userId, ...input });
      },
    },
  };
}
