// Folded-in account deletion for the `chat` function.
//
// WHY THIS LIVES IN chat: the Appwrite free plan caps the project at 2
// functions, so a standalone delete-account function can't deploy. Deletion is
// invoked by POSTing { action: "delete-account" } to `chat`; main.js dispatches
// here before any chat logic runs.
//
// SECURITY: only ever deletes the AUTHENTICATED caller, identified by the
// `x-appwrite-user-id` header Appwrite sets (never from request input). Even
// though chat's dynamic key now carries users.write/files.write, the worst a
// caller can do is delete their own account.
//
// HONESTY: the app tells the user their data is gone only on ok: true, so that
// is returned only after a last look found nothing. Anything else is ok: false.
//
// Env vars required: DB_ID (falls back to RL_DB_ID, already set for rate
// limiting), MEDS_COLLECTION_ID, ADHERENCE_COLLECTION_ID, and PHOTOS_BUCKET_ID
// if the app uses profile photos. Without them nothing is deleted.

import { Client, Databases, Query, Storage, Users } from "node-appwrite";
import { purgeRateLimitDocs } from "./rateLimit.js";

const DB_ID = process.env.DB_ID || process.env.RL_DB_ID || "";
const COLLECTIONS = {
  meds: process.env.MEDS_COLLECTION_ID || "",
  adherence: process.env.ADHERENCE_COLLECTION_ID || "",
};
const PHOTOS_BUCKET = process.env.PHOTOS_BUCKET_ID || "";

// Appwrite cuts the call off at 30 s. Stop early enough to still answer.
const STOP_AFTER_MS = 24_000;
// Once the user record is gone they can't try again, so the last sweep gets
// some of the time that is left.
const SWEEP_STOP_AFTER_MS = 27_000;
// Answer by now even if Appwrite never does. The 30 s also covers the start-up
// time before this code runs.
const ANSWER_BY_MS = 28_000;
const SWEEP_PAUSE_MS = 500;
const PAGE = 100;
const BATCH = 20;

function makeClient(req) {
  const endpoint =
    process.env.APPWRITE_FUNCTION_API_ENDPOINT ||
    process.env.APPWRITE_ENDPOINT ||
    "https://cloud.appwrite.io/v1";
  const project =
    process.env.APPWRITE_FUNCTION_PROJECT_ID || process.env.APPWRITE_PROJECT_ID;
  const key = req.headers?.["x-appwrite-key"] || process.env.APPWRITE_API_KEY;
  if (!project || !key) return null;
  return new Client().setEndpoint(endpoint).setProject(project).setKey(key);
}

// A 404 means it is already deleted, by an earlier try or a second phone. A
// missing bucket is a 404 too, but that is a wrong setting, not a deleted photo.
async function unlessGone(call) {
  try {
    return await call;
  } catch (e) {
    if (e?.code !== 404 || e.type === "storage_bucket_not_found") throw e;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function handleDeleteAccount({ req, res, log, error, userId }) {
  const startedAt = Date.now();
  let stopAt = startedAt + STOP_AFTER_MS;

  const fail = (reason, message) => {
    error(`delete-account: ${message}`);
    return res.json({ ok: false, _error: reason }, 500);
  };

  const client = makeClient(req);
  if (!client || !DB_ID || !COLLECTIONS.meds || !COLLECTIONS.adherence) {
    return fail("server_misconfigured", "missing API key, project, DB id or collection id.");
  }

  const db = new Databases(client);
  const storage = new Storage(client);
  const users = new Users(client);
  const deleted = { meds: 0, adherence: 0, photo: false };
  const failed = { count: 0, first: "" };
  const tally = () =>
    `${deleted.meds} meds, ${deleted.adherence} adherence, photo=${deleted.photo}` +
    (failed.count ? `, ${failed.count} failed deletes (first: ${failed.first})` : "");

  // Every step starts through here, so nothing new starts once time is up.
  const inTime = async (start) => {
    if (Date.now() >= stopAt) throw new Error("out of time");
    return start();
  };

  const list = async (name) => {
    const query = [Query.equal("userId", userId), Query.limit(PAGE)];
    return (await inTime(() => db.listDocuments(DB_ID, COLLECTIONS[name], query))).documents;
  };

  // Delete every row the user owns. Returns only once a list comes back empty.
  // A failed row is tried again next round; a round that deletes nothing stops.
  const purge = async (name) => {
    for (;;) {
      const rows = await list(name);
      if (!rows.length) return;
      let gone = 0;
      for (let i = 0; i < rows.length; i += BATCH) {
        const results = await inTime(() =>
          Promise.allSettled(
            rows
              .slice(i, i + BATCH)
              .map((row) => unlessGone(db.deleteDocument(DB_ID, COLLECTIONS[name], row.$id)))
          )
        );
        for (const r of results) {
          if (r.status === "fulfilled") {
            gone++;
            deleted[name]++;
          } else {
            failed.count++;
            failed.first ||= `${r.reason?.message ?? r.reason}`;
          }
        }
      }
      if (!gone) {
        const ids = rows.slice(0, 5).map((row) => row.$id).join(", ");
        throw new Error(`${rows.length} ${name} rows would not delete (${ids})`);
      }
    }
  };

  try {
    // 1. Profile photo (file id lives in user prefs). No user record means a
    // second call got here first. It deleted the photo before the user, so
    // there is no photo left to look for.
    const prefs = await inTime(() => unlessGone(users.getPrefs(userId)));
    const fileId = prefs?.photoFileId;
    if (fileId && !PHOTOS_BUCKET) {
      return fail("server_misconfigured", "the user has a photo but PHOTOS_BUCKET_ID is not set.");
    }
    if (fileId) {
      await inTime(() => unlessGone(storage.deleteFile(PHOTOS_BUCKET, fileId)));
      deleted.photo = true;
    }

    // 2. App data BEFORE the user record, so a partial failure leaves a
    // retryable account rather than orphaned PHI with no owner. Meds go before
    // doses: a med that outlives its doses would show taken ones as not taken.
    // Another phone may still be saving, so look again before moving on.
    let left;
    do {
      await purge("meds");
      await purge("adherence");
      left = await Promise.all([list("meds"), list("adherence")]);
    } while (left.flat().length);

    // 3. The user record last; this also invalidates all sessions. Ask again
    // after an error: it may have gone through, and then they can't retry.
    const deleteUser = () => inTime(() => unlessGone(users.delete(userId)));
    await deleteUser().catch(deleteUser);
  } catch (e) {
    return fail("delete_failed", `stopped: ${e?.message ?? e}. So far: ${tally()}`);
  }

  // 4. A save that was already on its way can land after that last look. The
  // user can't come back to clear it, so keep trying until time is up.
  stopAt = startedAt + SWEEP_STOP_AFTER_MS;
  const sweep = async (name) => {
    let why;
    for (;;) {
      try {
        return await purge(name);
      } catch (e) {
        if (Date.now() >= stopAt) throw why ?? e;
        why = e;
        await sleep(SWEEP_PAUSE_MS);
      }
    }
  };
  // Limiter counters carry the userId; drop them too (best-effort). Not before
  // now: a deletion that stops halfway must not hand out a fresh AI budget.
  const limiter = Promise.race([
    purgeRateLimitDocs(req, userId).catch((e) => error(`rate-limit cleanup failed: ${e?.message ?? e}`)),
    sleep(stopAt - Date.now()),
  ]);
  const late = sleep(startedAt + ANSWER_BY_MS - Date.now()).then(() => {
    throw new Error("no answer in time");
  });
  const swept = await Promise.allSettled([
    Promise.race([sweep("meds"), late]),
    Promise.race([sweep("adherence"), late]),
  ]);
  await limiter;
  const stuck = swept.filter((r) => r.status === "rejected").map((r) => r.reason?.message ?? r.reason);
  if (stuck.length) {
    return fail("rows_left", `USER DELETED, ROWS MAY BE LEFT, remove them by hand: ${stuck.join("; ")}. ${tally()}`);
  }

  log(`deleted account: ${tally()}`);
  return res.json({ ok: true, deleted }, 200);
}
