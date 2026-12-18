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
// Env vars used: DB_ID (falls back to RL_DB_ID, already set for rate limiting),
// MEDS_COLLECTION_ID, ADHERENCE_COLLECTION_ID, PHOTOS_BUCKET_ID (optional).

import { Client, Databases, Query, Storage, Users } from "node-appwrite";
import { purgeRateLimitDocs } from "./rateLimit.js";

const DB_ID = process.env.DB_ID || process.env.RL_DB_ID || "";
const MEDS_COL = process.env.MEDS_COLLECTION_ID || "";
const ADHERENCE_COL = process.env.ADHERENCE_COLLECTION_ID || "";
const PHOTOS_BUCKET = process.env.PHOTOS_BUCKET_ID || "";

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

// Delete every row owned by userId in `col`, paging until none remain.
async function purgeCollection(db, col, userId, error) {
  if (!DB_ID || !col) return 0;
  let deleted = 0;
  for (let page = 0; page < 40; page++) {
    const res = await db.listDocuments(DB_ID, col, [
      Query.equal("userId", userId),
      Query.limit(100),
    ]);
    if (!res.documents.length) break;
    for (const doc of res.documents) {
      try {
        await db.deleteDocument(DB_ID, col, doc.$id);
        deleted++;
      } catch (e) {
        error(`delete doc ${doc.$id} failed: ${e?.message ?? e}`);
      }
    }
    if (res.documents.length < 100) break;
  }
  return deleted;
}

export async function handleDeleteAccount({ req, res, log, error, userId }) {
  const client = makeClient(req);
  if (!client || !DB_ID) {
    error("delete-account misconfigured: missing API key/project/DB id.");
    return res.json({ ok: false, _error: "server_misconfigured" }, 500);
  }

  const db = new Databases(client);
  const storage = new Storage(client);
  const users = new Users(client);
  const deleted = { meds: 0, adherence: 0, photo: false };

  try {
    // 1. Profile photo (best-effort; file id lives in user prefs).
    if (PHOTOS_BUCKET) {
      try {
        const prefs = await users.getPrefs(userId);
        const fileId = prefs?.photoFileId;
        if (fileId) {
          await storage.deleteFile(PHOTOS_BUCKET, fileId);
          deleted.photo = true;
        }
      } catch (e) {
        error(`photo cleanup failed: ${e?.message ?? e}`);
      }
    }

    // 2. App data BEFORE the user record, so a partial failure leaves a
    // retryable account rather than orphaned PHI with no owner.
    deleted.meds = await purgeCollection(db, MEDS_COL, userId, error);
    deleted.adherence = await purgeCollection(db, ADHERENCE_COL, userId, error);

    // Limiter counters carry the userId; drop them too (best-effort).
    await purgeRateLimitDocs(req, userId).catch((e) => error(`rate-limit cleanup failed: ${e?.message ?? e}`));

    // 3. The user record last — this also invalidates all sessions.
    await users.delete(userId);

    log(`deleted account ${userId}: ${deleted.meds} meds, ${deleted.adherence} adherence, photo=${deleted.photo}`);
    return res.json({ ok: true, deleted }, 200);
  } catch (e) {
    error(`delete-account failed for ${userId}: ${e?.message ?? e}`);
    return res.json({ ok: false, _error: "delete_failed" }, 500);
  }
}
