import { storage } from "../src/utils/storage";
import { ID, adherenceApi, moveApi, type NewMed } from "./appwrite";
import { clearLocalAdherence, createLocalStore } from "./store/local";
import type { RawAdherence } from "./store/types";

const LOCAL_MEDS_KEY = "meds:local";
const LOCAL_USER_NAME_KEY = "local-user-name";
// "<account id>|<local med id>" -> the med's id in that account.
const CLOUD_IDS_KEY = "meds:local:cloud-ids";

export type MigrationResult = {
  medsMigrated: number;
  adherenceMigrated: number;
  partial: boolean;
};

// How many guest medications are waiting on this device (0 when none).
export async function countLocalMeds(): Promise<number> {
  const raw = await storage.get<unknown>(LOCAL_MEDS_KEY, []);
  return Array.isArray(raw) ? raw.length : 0;
}

// The smallest limit Appwrite documents is 100 rows in a transaction. One is
// for the med.
const DOSES_PER_SAVE = 99;
// People wait for this on the sign-in button.
const GIVE_UP_AFTER_MS = 90_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const doseKey = (a: RawAdherence) => `${a.date}|${a.time ?? ""}`;

// A med's whole history on this device, oldest first. A dose can be stored in
// both the old and the new format; the later one counts.
async function localDoses(medId: string): Promise<RawAdherence[]> {
  const all = await createLocalStore().adherence.listForWindow("0000-01-01", "9999-12-31");
  const byDose = new Map(all.filter((a) => a.medId === medId).map((a) => [doseKey(a), a]));
  return [...byDose.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// Returns once every row is in the account, and throws otherwise.
async function moveMed(med: NewMed, medId: string, doses: RawAdherence[], giveUpAt: number) {
  let check = false;
  for (let i = 0; i === 0 || i < doses.length; i += DOSES_PER_SAVE) {
    const last = i + DOSES_PER_SAVE >= doses.length;
    for (let tries = 1; ; tries++) {
      try {
        await moveApi.save({
          userId: med.userId,
          medId,
          doses: doses.slice(i, i + DOSES_PER_SAVE),
          med: last ? med : undefined,
          check,
        });
        break;
      } catch (err) {
        // 429: too many requests this minute, so a later try can work.
        const busy = (err as { code?: unknown })?.code === 429;
        if (Date.now() >= giveUpAt || (!busy && tries >= 3)) throw err;
        // It may already be stored: by an earlier move that was cut short, or
        // just now with only the answer lost.
        check = true;
        await sleep(busy ? 15_000 : 1_000);
      }
    }
  }
}

// One move at a time: two at once would put every med in the account twice.
let lastMove: Promise<unknown> = Promise.resolve();
export function migrateLocalToCloud(cloudUserId: string): Promise<MigrationResult | null> {
  const move = lastMove.then(() => moveEverything(cloudUserId));
  lastMove = move.catch(() => {});
  return move;
}

/**
 * Moves everything from the local store into the cloud under the given
 * userId. Safe to call when the local store is empty (returns null).
 *
 * Each med moves with its dose times, original creation date (the anchor for
 * "every N days" schedules) and its per-dose adherence history. It is removed
 * from this device only once all of that is confirmed to be in the account.
 * Otherwise it stays here untouched, `partial` is true, and the next call
 * carries on from there.
 */
async function moveEverything(cloudUserId: string): Promise<MigrationResult | null> {
  const localMedsRaw = await storage.get<unknown>(LOCAL_MEDS_KEY, []);
  if (!Array.isArray(localMedsRaw) || localMedsRaw.length === 0) return null;

  const localStore = createLocalStore();
  const localMeds = await localStore.meds.list();

  // Choose and save every med's cloud id before anything is sent, so that a
  // move cut short goes on under the same ids instead of adding second copies.
  const cloudIds = { ...(await storage.getStrict<Record<string, string>>(CLOUD_IDS_KEY, {})) };
  const idKey = (medId: string) => `${cloudUserId}|${medId}`;
  for (const m of localMeds) cloudIds[idKey(m.id)] ??= ID.unique();
  await storage.setStrict(CLOUD_IDS_KEY, cloudIds);

  const giveUpAt = Date.now() + GIVE_UP_AFTER_MS;
  let medsMigrated = 0;
  let adherenceMigrated = 0;
  let partial = false;

  for (const m of localMeds) {
    if (Date.now() >= giveUpAt) {
      partial = true;
      break;
    }
    const med: NewMed = {
      userId: cloudUserId,
      name: m.name,
      dosage: m.dosage,
      frequency: m.frequency,
      timeHHmm: m.timeHHmm,
      times: m.times,
      timeOfDayISO: m.timeOfDayISO,
      note: m.note,
      notify: m.notify,
      kind: m.kind,
      asNeeded: m.asNeeded,
      endDate: m.endDate,
      weekdays: m.weekdays,
      followUp: m.followUp,
      createdAt: m.createdAt,
    };
    try {
      const cloudId = cloudIds[idKey(m.id)];
      const doses = await localDoses(m.id);
      await moveMed(med, cloudId, doses, giveUpAt);
      // A reminder's "Taken" button may have changed a dose in the meantime.
      const sent = new Map(doses.map((a) => [doseKey(a), a.taken]));
      for (;;) {
        const late = (await localDoses(m.id)).filter((a) => sent.get(doseKey(a)) !== a.taken);
        if (!late.length) break;
        for (const a of late) {
          await adherenceApi.setTaken({ ...a, userId: cloudUserId, medId: cloudId });
          sent.set(doseKey(a), a.taken);
        }
      }

      await localStore.meds.remove(m.id);
      medsMigrated++;
      adherenceMigrated += [...sent.values()].filter(Boolean).length;
    } catch (err) {
      partial = true;
      if (__DEV__) console.warn("[migration] med failed", m.name, err);
    }
  }

  // A med added here while the others were moving stays as well.
  if ((await localStore.meds.list()).length > 0) partial = true;

  // Keep the guest name while anything is still stored locally, so the
  // leftover meds still belong to the same guest profile.
  if (!partial) {
    // Strict: if this fails, the meds are back after a restart, and only their
    // saved ids stop the next move from adding them a second time.
    await storage.setStrict(LOCAL_MEDS_KEY, []);
    await clearLocalAdherence();
    await storage.set(CLOUD_IDS_KEY, {});
    await storage.set(LOCAL_USER_NAME_KEY, "");
  }

  return { medsMigrated, adherenceMigrated, partial };
}
