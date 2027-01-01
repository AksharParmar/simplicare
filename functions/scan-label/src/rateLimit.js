// Per-user rate limiting + Claude token budgeting for SimpliCare functions.
//
// WHY THIS EXISTS: `chat` and `scan-label` are scoped execute:["users"], and
// sign-up is open, so without this any single free account can script unbounded
// calls and drain the Anthropic bill. This gate:
//   - requires a verified email (so a scripted farm of throwaway sign-ups
//     can't each claim a fresh budget),
//   - allows one in-flight call per (user, function): a lock document makes
//     the read-check-write below race-free, so parallel requests can't all
//     read "0 used" and slip past the caps,
//   - caps, per user per UTC day: request bursts (per-minute), total requests
//     (per-day) and Claude tokens consumed (per-day), and
//   - caps total Claude tokens per function per UTC day across ALL users, as a
//     backstop on the overall bill.
//
// STORAGE: documents in the `rate_limits` collection, one per (user, function)
// counter, one per in-flight lock, and one global counter per function. They
// are rolling records: when the stored minute/day window rolls over, the
// counter resets in place, so documents never accumulate (no cleanup job).
// Docs are created with NO permissions, so only the server API key can read or
// write them: users cannot see or tamper with their own limits.
//
// This file is duplicated in each function's src/ so every function stays a
// self-contained console deploy. Keep the two copies identical.

import { Client, Databases, Users } from "node-appwrite";
import crypto from "node:crypto";

// Fail CLOSED: if the limit store is unreachable/misconfigured, reject the call
// rather than run Claude with no ceiling. The feature is briefly unavailable,
// but the bill can't run away.
const FAIL_OPEN = false;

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

// All users combined, per function per UTC day. The global counter is updated
// best-effort (not under a lock), so it can undercount slightly under heavy
// concurrency; it's a backstop, the Anthropic console spend limit is the
// hard one.
const GLOBAL_TOKENS_PER_DAY = {
  chat: intEnv("RL_CHAT_GLOBAL_TOKENS_DAY", 2_000_000),
  "scan-label": intEnv("RL_SCAN_GLOBAL_TOKENS_DAY", 1_000_000),
};
const GLOBAL_USER = "__global__";

// A lock older than this is treated as abandoned (function timeout is 30s).
const LOCK_TTL_S = 45;

// PAYWALL EXTENSION POINT: when you add paid tiers, look the user's plan up
// here (e.g. read a `plan` attribute from a profiles collection, or an Appwrite
// user label) and return larger limits for paying users. Free tier for now.
function resolveLimits(fn /*, userId */) {
  return LIMITS[fn] ?? LIMITS.chat;
}

const DB_ID = process.env.RL_DB_ID || "";
const COLLECTION_ID = process.env.RL_COLLECTION_ID || "rate_limits";
const FUNCTIONS = Object.keys(LIMITS);

function makeClient(req) {
  const endpoint =
    process.env.APPWRITE_FUNCTION_API_ENDPOINT ||
    process.env.APPWRITE_ENDPOINT ||
    "https://cloud.appwrite.io/v1";
  const project =
    process.env.APPWRITE_FUNCTION_PROJECT_ID || process.env.APPWRITE_PROJECT_ID;
  // Prefer the dynamic key Appwrite injects when the function has scopes; fall
  // back to a static APPWRITE_API_KEY function variable (simplest console path).
  const key = req.headers?.["x-appwrite-key"] || process.env.APPWRITE_API_KEY;
  if (!project || !key) return null;
  return new Client().setEndpoint(endpoint).setProject(project).setKey(key);
}

function makeDb(req) {
  const client = makeClient(req);
  if (!client || !DB_ID) return null;
  return new Databases(client);
}

// Deterministic 36-char doc id so we can get/update in place without querying.
function docId(userId, fn) {
  return crypto.createHash("sha256").update(`${userId}:${fn}`).digest("hex").slice(0, 36);
}

const lockId = (userId, fn) => docId(userId, `${fn}:lock`);

/**
 * True when the caller's email is verified. Throws if the lookup itself fails
 * (callers should treat that as "service unavailable", not "unverified").
 * Needs the `users.read` scope on the function.
 */
export async function isEmailVerified(req, userId) {
  const client = makeClient(req);
  if (!client) throw new Error("no API key/project for user lookup");
  const user = await new Users(client).get(userId);
  return user?.emailVerification === true;
}

function unavailable(log, fn, why) {
  if (log) log(`[rate-limit] ${why} for ${fn}; failing ${FAIL_OPEN ? "open" : "closed"}`);
  return FAIL_OPEN
    ? { ok: true, degraded: true, release: async () => {} }
    : { ok: false, status: 503, retryAfter: 30, reason: "limiter_unavailable" };
}

// Take the per-(user, fn) lock. Returns false if another call holds it.
async function acquireLock(db, userId, fn) {
  const id = lockId(userId, fn);
  const nowS = Math.floor(Date.now() / 1000);
  // Same attribute shape as a counter doc (the collection's schema); the lock's
  // timestamp rides in minWindow.
  const data = { userId, fn, minWindow: nowS, minCount: 0, dayWindow: 0, dayCount: 0, tokensDay: 0 };
  try {
    await db.createDocument(DB_ID, COLLECTION_ID, id, data, []);
    return true;
  } catch (e) {
    if (e?.code !== 409) throw e;
  }
  // Held. Take it over only if it's stale (a crashed/timed-out execution).
  const held = await db.getDocument(DB_ID, COLLECTION_ID, id).catch(() => null);
  if (held && nowS - (held.minWindow ?? 0) < LOCK_TTL_S) return false;
  await db.deleteDocument(DB_ID, COLLECTION_ID, id).catch(() => {});
  try {
    await db.createDocument(DB_ID, COLLECTION_ID, id, data, []);
    return true;
  } catch {
    return false; // someone else took it over first
  }
}

async function releaseLock(db, userId, fn, log) {
  try {
    await db.deleteDocument(DB_ID, COLLECTION_ID, lockId(userId, fn));
  } catch (e) {
    // Not fatal: the lock expires after LOCK_TTL_S.
    if (log) log(`[rate-limit] lock release failed for ${fn}: ${e?.message ?? e}`);
  }
}

/**
 * Gate one request. Returns either:
 *   { ok: true, commitTokens(used), release() }: proceed; call commitTokens
 *        with the Claude usage after a successful call, and ALWAYS call
 *        release() when done (use try/finally).
 *   { ok: false, status, retryAfter, reason }: reject.
 */
export async function checkRateLimit(req, fn, userId, log) {
  const limits = resolveLimits(fn, userId);
  let db;
  try {
    db = makeDb(req);
  } catch {
    db = null;
  }
  if (!db) return unavailable(log, fn, "store not configured");

  try {
    if (!(await acquireLock(db, userId, fn))) {
      return { ok: false, status: 429, retryAfter: 5, reason: "in_flight" };
    }
  } catch (e) {
    return unavailable(log, fn, `lock failed (${e?.message ?? e})`);
  }
  const release = () => releaseLock(db, userId, fn, log);

  try {
    const now = Date.now();
    const minWindow = Math.floor(now / 60000);
    const dayWindow = Math.floor(now / 86400000);
    const id = docId(userId, fn);

    // Neither read needs the other, so wait for both at once.
    const read = (key) => db.getDocument(DB_ID, COLLECTION_ID, key).catch(() => null);
    const [doc, globalDoc] = await Promise.all([read(id), read(docId(GLOBAL_USER, fn))]);
    const minCount = doc && doc.minWindow === minWindow ? doc.minCount : 0;
    const dayCount = doc && doc.dayWindow === dayWindow ? doc.dayCount : 0;
    const tokensDay = doc && doc.dayWindow === dayWindow ? doc.tokensDay : 0;
    const globalTokens = globalDoc && globalDoc.dayWindow === dayWindow ? globalDoc.tokensDay : 0;

    let reject = null;
    if (minCount >= limits.perMinute) {
      reject = { retryAfter: 60 - (Math.floor(now / 1000) % 60), reason: "per_minute" };
    } else if (dayCount >= limits.perDay) {
      reject = { retryAfter: secondsToNextDay(now), reason: "per_day" };
    } else if (tokensDay >= limits.tokensPerDay) {
      reject = { retryAfter: secondsToNextDay(now), reason: "token_budget" };
    } else if (globalTokens >= (GLOBAL_TOKENS_PER_DAY[fn] ?? GLOBAL_TOKENS_PER_DAY.chat)) {
      if (log) log(`[rate-limit] GLOBAL daily token budget reached for ${fn}`);
      reject = { retryAfter: secondsToNextDay(now), reason: "service_budget" };
    }
    if (reject) {
      await release();
      return { ok: false, status: 429, ...reject };
    }

    // Reserve the slot: bump request counters now, carry token total forward.
    // Safe without a race: we hold this (user, fn)'s lock.
    const next = {
      userId,
      fn,
      minWindow,
      minCount: minCount + 1,
      dayWindow,
      dayCount: dayCount + 1,
      tokensDay,
    };
    if (doc) await db.updateDocument(DB_ID, COLLECTION_ID, id, next);
    // Empty permissions => only the server API key can touch this doc.
    else await db.createDocument(DB_ID, COLLECTION_ID, id, next, []);

    return {
      ok: true,
      release,
      commitTokens: async (used) => {
        // Two separate documents, so charge both at once. addTokens never
        // throws, so this always waits for both before the lock is released.
        await Promise.all([
          addTokens(db, userId, fn, dayWindow, used, log),
          addTokens(db, GLOBAL_USER, fn, dayWindow, used, log),
        ]);
      },
    };
  } catch (e) {
    await release();
    return unavailable(log, fn, `store error (${e?.message ?? e})`);
  }
}

// Fold the real Claude token usage into today's running total (best-effort).
async function addTokens(db, userId, fn, dayWindow, used, log) {
  if (!used || used <= 0) return;
  const id = docId(userId, fn);
  try {
    const doc = await db.getDocument(DB_ID, COLLECTION_ID, id).catch(() => null);
    const base = doc && doc.dayWindow === dayWindow ? doc.tokensDay ?? 0 : 0;
    if (doc) {
      await db.updateDocument(DB_ID, COLLECTION_ID, id, { dayWindow, tokensDay: base + used });
    } else {
      await db.createDocument(
        DB_ID,
        COLLECTION_ID,
        id,
        { userId, fn, minWindow: 0, minCount: 0, dayWindow, dayCount: 0, tokensDay: used },
        []
      );
    }
  } catch (e) {
    if (log) log(`[rate-limit] token commit failed: ${e?.message ?? e}`);
  }
}

/** Remove every limiter document tied to userId (used on account deletion). */
export async function purgeRateLimitDocs(req, userId) {
  const db = makeDb(req);
  if (!db) return;
  for (const fn of FUNCTIONS) {
    for (const id of [docId(userId, fn), lockId(userId, fn)]) {
      await db.deleteDocument(DB_ID, COLLECTION_ID, id).catch(() => {});
    }
  }
}

function secondsToNextDay(now) {
  return Math.ceil((Math.floor(now / 86400000) + 1) * 86400 - now / 1000);
}
