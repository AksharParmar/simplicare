import { storage } from "../src/utils/storage";
import { createCloudStore } from "./store/cloud";
import { createLocalStore } from "./store/local";

const LOCAL_MEDS_KEY = "meds:local";
const LOCAL_ADHERENCE_KEY = "adherence:local";
const LOCAL_USER_NAME_KEY = "local-user-name";

export type MigrationResult = {
  medsMigrated: number;
  adherenceMigrated: number;
  partial: boolean;
};

/**
 * Reads everything from the local store, writes it into the cloud store under
 * the given userId, then clears the local namespace. Safe to call when the
 * local store is empty (returns early). Returns null when there was nothing
 * to migrate.
 */
export async function migrateLocalToCloud(cloudUserId: string): Promise<MigrationResult | null> {
  const localMedsRaw = await storage.get<unknown>(LOCAL_MEDS_KEY, []);
  if (!Array.isArray(localMedsRaw) || localMedsRaw.length === 0) return null;

  const localStore = createLocalStore();
  const cloudStore = createCloudStore(cloudUserId);

  const localMeds = await localStore.meds.list();
  let medsMigrated = 0;
  let partial = false;
  const idMap: Record<string, string> = {};

  for (const m of localMeds) {
    try {
      const created = await cloudStore.meds.create({
        name: m.name,
        dosage: m.dosage,
        frequency: m.frequency,
        timeHHmm: m.timeHHmm,
        timeOfDayISO: m.timeOfDayISO,
        note: m.note,
        notify: m.notify,
      });
      idMap[m.id] = created.id;
      medsMigrated++;
    } catch (err) {
      partial = true;
      if (__DEV__) console.warn("[migration] med failed", m.name, err);
    }
  }

  // Use a window wide enough to capture all dated adherence the local store has.
  const allAdherence = await localStore.adherence.listForWindow("0000-01-01", "9999-12-31");
  let adherenceMigrated = 0;
  for (const a of allAdherence) {
    const newMedId = idMap[a.medId];
    if (!newMedId) continue;
    try {
      await cloudStore.adherence.setTaken({
        medId: newMedId,
        date: a.date,
        taken: a.taken,
      });
      if (a.taken) adherenceMigrated++;
    } catch (err) {
      partial = true;
      if (__DEV__) console.warn("[migration] adherence failed", a.medId, a.date, err);
    }
  }

  // Clear local namespace whether the migration was fully clean or partial;
  // user is now in cloud mode and the cloud is the source of truth.
  await storage.set(LOCAL_MEDS_KEY, []);
  await storage.set(LOCAL_ADHERENCE_KEY, {});
  await storage.set(LOCAL_USER_NAME_KEY, "");

  return { medsMigrated, adherenceMigrated, partial };
}
