import { adherenceApi, medsApi, type MedicationDoc } from "../appwrite";
import { storage } from "../../src/utils/storage";
import type { CreateMedInput, ItemKind, RawAdherence, RawMed, Store } from "./types";

// Mockup only: the Appwrite collection has no `kind` attribute yet (and rejects
// unknown fields), so kinds for cloud items are kept in an encrypted map on
// this device. The real build adds the attribute and drops this.
const KINDS_KEY = "mockup.cloud-kinds";
const readKinds = () => storage.get<Record<string, ItemKind>>(KINDS_KEY, {});
async function writeKind(id: string, kind: ItemKind | undefined) {
  if (!kind) return;
  await storage.set(KINDS_KEY, { ...(await readKinds()), [id]: kind });
}
const withKind = (m: RawMed, kinds: Record<string, ItemKind>): RawMed =>
  kinds[m.id] ? { ...m, kind: kinds[m.id] } : m;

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
        const [docs, kinds] = await Promise.all([medsApi.listMine(userId), readKinds()]);
        return docs.map((d) => withKind(fromDoc(d), kinds));
      },
      async get(id) {
        const [doc, kinds] = await Promise.all([medsApi.get(id), readKinds()]);
        return withKind(fromDoc(doc), kinds);
      },
      async create({ kind, ...input }: CreateMedInput) {
        const doc = await medsApi.create({ userId, ...input });
        await writeKind(doc.$id, kind);
        return { ...fromDoc(doc), kind };
      },
      async update(id, { kind, ...patch }) {
        const doc = await medsApi.update(id, patch);
        await writeKind(id, kind);
        return withKind(fromDoc(doc), await readKinds());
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
