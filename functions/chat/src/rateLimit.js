// Per-user rate limiting + Claude token budgeting for SimpliCare functions.
//
// WHY THIS EXISTS: `chat` and `scan-label` are scoped execute:["users"], and
// sign-up is open, so without this any single free account can script unbounded
// calls and drain the Anthropic bill. This gate caps, per user per UTC day:
//   - request bursts (per-minute),
//   - total requests (per-day), and
//   - Claude tokens consumed (per-day)  <- the real cost lever.
//
// STORAGE: one document per (user, function) in the `rate_limits` collection.
// It is a rolling record — when the stored minute/day window rolls over, the
// counter resets in place, so documents never accumulate (no cleanup job).
// The doc is created with NO permissions, so only the server API key can read
// or write it: users cannot see or tamper with their own limits.
//
// This file is duplicated in each function's src/ so every function stays a
// self-contained console deploy. Keep the two copies in sync.

import { Client, Databases } from "node-appwrite";
import crypto from "node:crypto";

// Fail-OPEN: if the limit store is unreachable/misconfigured, allow the call
// rather than brick the feature — but log loudly. Appwrite's native per-user
// execution rate limit (set in the console) is the backstop. Flip to false to
// fail CLOSED (reject when the store is down) for stricter cost protection.
const FAIL_OPEN = true;

function intEnv(name, dflt) {
  const v = parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(v) && v > 0 ? v : dflt;
}

// Free-tier ceilings. Override any of these per deployment with a function
// environment variable (no code change needed).
const LIMITS = {
  chat: {
    perMinute: intEnv("RL_CHAT_PER_MIN", 15),
    perDay: intEnv("RL_CHAT_PER_DAY", 200),
    tokensPerDay: intEnv("RL_CHAT_TOKENS_DAY", 60000),
  },
  "scan-label": {
    perMinute: intEnv("RL_SCAN_PER_MIN", 8),
    perDay: intEnv("RL_SCAN_PER_DAY", 60),
    tokensPerDay: intEnv("RL_SCAN_TOKENS_DAY", 40000),
  },
};

// PAYWALL EXTENSION POINT: when you add paid tiers, look the user's plan up
// here (e.g. read a `plan` attribute from a profiles collection, or an Appwrite
// user label) and return larger limits for paying users. Free tier for now.
function resolveLimits(fn /*, userId */) {
  return LIMITS[fn] ?? LIMITS.chat;
}

const DB_ID = process.env.RL_DB_ID || "";
const COLLECTION_ID = process.env.RL_COLLECTION_ID || "rate_limits";

function makeDb(req) {
  const endpoint =
    process.env.APPWRITE_FUNCTION_API_ENDPOINT ||
    process.env.APPWRITE_ENDPOINT ||
    "https://cloud.appwrite.io/v1";
  const project =
    process.env.APPWRITE_FUNCTION_PROJECT_ID || process.env.APPWRITE_PROJECT_ID;
  // Prefer the dynamic key Appwrite injects when the function has scopes; fall
  // back to a static APPWRITE_API_KEY function variable (simplest console path).
  const key = req.headers?.["x-appwrite-key"] || process.env.APPWRITE_API_KEY;
  if (!project || !key || !DB_ID) return null;
  const client = new Client().setEndpoint(endpoint).setProject(project).setKey(key);
  return new Databases(client);
}

// Deterministic 36-char doc id so we can get/update in place without querying.
function docId(userId, fn) {
  return crypto.createHash("sha256").update(`${userId}:${fn}`).digest("hex").slice(0, 36);
}

/**
 * Gate one request. Reserves the request slot up-front (so failed/retried
 * Claude calls still count against the burst cap). Returns either:
 *   { ok: true, commitTokens?(used) }  — proceed; call commitTokens with the
 *                                        Claude usage after a successful call.
 *   { ok: false, status: 429, retryAfter, reason }  — reject.
 */
export async function checkRateLimit(req, fn, userId, log) {
  const limits = resolveLimits(fn, userId);
  let db;
  try {
    db = makeDb(req);
  } catch (e) {
    db = null;
  }
  if (!db) {
    if (log) log(`[rate-limit] store unavailable for ${fn}; failing ${FAIL_OPEN ? "open" : "closed"}`);
    return FAIL_OPEN ? { ok: true, degraded: true } : { ok: false, status: 503, retryAfter: 30, reason: "limiter_unavailable" };
  }

  const now = Date.now();
  const minWindow = Math.floor(now / 60000);
  const dayWindow = Math.floor(now / 86400000);
  const id = docId(userId, fn);

  let doc = null;
  try {
    doc = await db.getDocument(DB_ID, COLLECTION_ID, id);
  } catch {
    doc = null; // first call for this (user, fn)
  }

  const minCount = doc && doc.minWindow === minWindow ? doc.minCount : 0;
  const dayCount = doc && doc.dayWindow === dayWindow ? doc.dayCount : 0;
  const tokensDay = doc && doc.dayWindow === dayWindow ? doc.tokensDay : 0;

  if (minCount >= limits.perMinute) {
    return { ok: false, status: 429, retryAfter: 60 - (Math.floor(now / 1000) % 60), reason: "per_minute" };
  }
  if (dayCount >= limits.perDay) {
    return { ok: false, status: 429, retryAfter: secondsToNextDay(now), reason: "per_day" };
  }
  if (tokensDay >= limits.tokensPerDay) {
    return { ok: false, status: 429, retryAfter: secondsToNextDay(now), reason: "token_budget" };
  }

  // Reserve the slot: bump request counters now, carry token total forward.
  const next = {
    userId,
    fn,
    minWindow,
    minCount: minCount + 1,
    dayWindow,
    dayCount: dayCount + 1,
    tokensDay,
  };
  try {
    if (doc) await db.updateDocument(DB_ID, COLLECTION_ID, id, next);
    // Empty permissions => only the server API key can touch this doc.
    else await db.createDocument(DB_ID, COLLECTION_ID, id, next, []);
  } catch (e) {
    if (log) log(`[rate-limit] reserve failed for ${fn}: ${e?.message ?? e}`);
    if (!FAIL_OPEN) return { ok: false, status: 503, retryAfter: 30, reason: "limiter_write_failed" };
  }

  return {
    ok: true,
    commitTokens: (used) => addTokens(db, id, dayWindow, used, log),
  };
}

// Fold the real Claude token usage into today's running total (best-effort).
async function addTokens(db, id, dayWindow, used, log) {
  if (!used || used <= 0) return;
  try {
    const doc = await db.getDocument(DB_ID, COLLECTION_ID, id);
    const base = doc.dayWindow === dayWindow ? doc.tokensDay ?? 0 : 0;
    await db.updateDocument(DB_ID, COLLECTION_ID, id, { dayWindow, tokensDay: base + used });
  } catch (e) {
    if (log) log(`[rate-limit] token commit failed: ${e?.message ?? e}`);
  }
}

function secondsToNextDay(now) {
  return Math.ceil((Math.floor(now / 86400000) + 1) * 86400 - now / 1000);
}
