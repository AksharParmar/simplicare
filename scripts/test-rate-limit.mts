// Tests for functions/*/src/rateLimit.js, run through the chat function.
// Run: node --experimental-strip-types --import ./scripts/test-loader.mjs scripts/test-rate-limit.mts
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Small limits of our own, so changing the real ones doesn't touch this test.
Object.assign(process.env, {
  RL_DB_ID: "db", APPWRITE_FUNCTION_PROJECT_ID: "p", APPWRITE_API_KEY: "k", ANTHROPIC_API_KEY: "k",
  RL_CHAT_PER_MIN: "3", RL_CHAT_PER_DAY: "10", RL_CHAT_TOKENS_DAY: "1000", RL_CHAT_GLOBAL_TOKENS_DAY: "5000",
});
const { server } = await import("node-appwrite" as string);
const { default: chat } = await import("../functions/chat/src/main.js");

const DAY = 20_000;
const NOW = DAY * 86_400_000 + 3_600_000 + 20_000; // 01:00:20 UTC
const MIN = Math.floor(NOW / 60_000);
Date.now = () => NOW;

const id = (user: string, fn = "chat") => createHash("sha256").update(`${user}:${fn}`).digest("hex").slice(0, 36);
const ME = id("u1"), ALL = id("__global__"), LOCK = id("u1", "chat:lock");
const count = (over = {}) => ({ userId: "u1", fn: "chat", minWindow: MIN, minCount: 1, dayWindow: DAY, dayCount: 4, tokensDay: 300, ...over });
const all = (over = {}) => ({ userId: "__global__", fn: "chat", minWindow: 0, minCount: 0, dayWindow: DAY, dayCount: 0, tokensDay: 900, ...over });
const lock = (ageS: number) => count({ minWindow: Math.floor(NOW / 1000) - ageS, minCount: 0, dayWindow: 0, dayCount: 0, tokensDay: 0 });

let claude = 0;
let claudeFails = false;
let logs: string[] = [];
const claudeAnswer = () => claudeFails
  ? new Response("busy", { status: 529 })
  : Response.json({ content: [{ text: "hi" }], usage: { input_tokens: 40, output_tokens: 10 } });
globalThis.fetch = (async () => { claude++; return claudeAnswer(); }) as typeof fetch;

function reset(docs: Record<string, object>) {
  server.docs = new Map(Object.entries(docs).map(([k, v]) => [k, { ...v }]));
  Object.assign(server, { calls: [], trips: 0, verified: true, fail: () => null, slow: () => false });
  claude = 0;
  claudeFails = false;
  logs = [];
}
async function ask() {
  const out = await chat({
    req: { headers: { "x-appwrite-user-id": "u1" }, bodyJson: { messages: [{ role: "user", content: "hello" }] } },
    res: { json: (body: any, status: number) => ({ status, body }) },
    log: (m: string) => logs.push(m),
    error: (m: string) => logs.push(m),
  });
  return [out.status, out.body.reason ?? out.body._error ?? out.body.reply, out.body.retryAfter];
}
const fail = (name: string, code = 500) => { server.fail = (call: string) => call === name ? Object.assign(new Error("down"), { code }) : null; };

let n = 0;
const test = async (name: string, fn: () => void | Promise<void>) => { await fn(); n++; console.log("ok -", name); };

await test("both functions ship the same limiter", () => {
  const src = (fn: string) => readFileSync(new URL(`../functions/${fn}/src/rateLimit.js`, import.meta.url), "utf8");
  assert.equal(src("chat"), src("scan-label"));
});

await test("allowed: counted, charged to the user and to everyone, lock released", async () => {
  reset({ [ME]: count(), [ALL]: all() });
  assert.deepEqual(await ask(), [200, "hi", undefined]);
  assert.deepEqual(Object.fromEntries(server.docs), {
    [ME]: count({ minCount: 2, dayCount: 5, tokensDay: 350 }),
    [ALL]: all({ tokensDay: 950 }),
  });
});

await test("allowed: the steps that need each other stay in order, the rest share a trip", async () => {
  assert.deepEqual(server.calls, [
    "user", `create ${LOCK}`, `get ${ME}`, `get ${ALL}`, `update ${ME}`,
    `get ${ME}`, `get ${ALL}`, `update ${ME}`, `update ${ALL}`, `delete ${LOCK}`,
  ]);
  assert.equal(server.trips, 7);
});

await test("first ever request creates both counters", async () => {
  reset({});
  assert.deepEqual(await ask(), [200, "hi", undefined]);
  assert.deepEqual(Object.fromEntries(server.docs), {
    [ME]: count({ dayCount: 1, tokensDay: 50 }),
    [ALL]: all({ tokensDay: 50 }),
  });
});

await test("a new minute and a new day start from zero", async () => {
  reset({ [ME]: count({ minWindow: MIN - 1, minCount: 3 }), [ALL]: all() });
  assert.equal((await ask())[0], 200);
  assert.deepEqual(server.docs.get(ME), count({ minCount: 1, dayCount: 5, tokensDay: 350 }));

  const old = { dayWindow: DAY - 1, tokensDay: 9999 };
  reset({ [ME]: count({ ...old, minWindow: MIN - 1500, dayCount: 10 }), [ALL]: all(old) });
  assert.equal((await ask())[0], 200);
  assert.deepEqual(server.docs.get(ME), count({ minCount: 1, dayCount: 1, tokensDay: 50 }));
  assert.deepEqual(server.docs.get(ALL), all({ tokensDay: 50 }));
});

// Each row is over every later limit as well, so the order of the checks shows too.
for (const [reason, retryAfter, me, everyone] of [
  ["per_minute", 40, { minCount: 3, dayCount: 10, tokensDay: 1000 }, { tokensDay: 5000 }],
  ["per_day", 82_780, { dayCount: 10, tokensDay: 1000 }, { tokensDay: 5000 }],
  ["token_budget", 82_780, { tokensDay: 1000 }, { tokensDay: 5000 }],
  ["service_budget", 82_780, {}, { tokensDay: 5000 }],
] as const) {
  await test(`over ${reason}: refused, nothing counted, lock released`, async () => {
    const before = { [ME]: count(me), [ALL]: all(everyone) };
    reset(before);
    assert.deepEqual(await ask(), [429, reason, retryAfter]);
    assert.deepEqual(Object.fromEntries(server.docs), before);
    assert.equal(claude, 0);
  });
}

await test("lock busy: refused and left alone", async () => {
  const before = { [ME]: count(), [ALL]: all(), [LOCK]: lock(44) };
  reset(before);
  assert.deepEqual(await ask(), [429, "in_flight", 5]);
  assert.deepEqual(Object.fromEntries(server.docs), before);
  assert.equal(claude, 0);
});

await test("lock left by a crash: taken over", async () => {
  reset({ [ME]: count(), [ALL]: all(), [LOCK]: lock(45) });
  assert.equal((await ask())[0], 200);
  assert.equal(server.docs.get(ME).tokensDay, 350);
  assert.equal(server.docs.has(LOCK), false);
});

await test("store down before Claude: closed, Claude never called", async () => {
  // A failed read of an existing counter looks like "no counter", so the
  // create that follows is what refuses the request.
  for (const call of ["user", `create ${LOCK}`, `get ${ME}`, `update ${ME}`]) {
    reset({ [ME]: count(), [ALL]: all() });
    fail(call);
    const [status, why] = await ask();
    assert.deepEqual([status, why], [503, call === "user" ? "unavailable" : "limiter_unavailable"], call);
    assert.deepEqual(Object.fromEntries(server.docs), { [ME]: count(), [ALL]: all() }, call);
    assert.equal(claude, 0, call);
  }
});

await test("charging one counter fails: the answer, the other counter and the lock are fine", async () => {
  for (const [broken, mine, everyone] of [[ME, 300, 950], [ALL, 350, 900]] as const) {
    reset({ [ME]: count(), [ALL]: all() });
    server.fail = (call: string) => claude && call === `update ${broken}` ? new Error("down") : null;
    assert.deepEqual(await ask(), [200, "hi", undefined]);
    assert.deepEqual([server.docs.get(ME).tokensDay, server.docs.get(ALL).tokensDay], [mine, everyone]);
    assert.equal(server.docs.has(LOCK), false);
    assert.equal(logs[0], "[rate-limit] token commit failed: down");
  }
});

await test("one charge is slow: the lock is kept until both are in", async () => {
  for (const slow of [ME, ALL]) {
    reset({ [ME]: count(), [ALL]: all() });
    server.slow = (call: string) => !!claude && call === `update ${slow}`;
    let atRelease: number[] = [];
    server.fail = (call: string) => {
      if (call === `delete ${LOCK}`) atRelease = [ME, ALL].map((k) => server.docs.get(k).tokensDay);
      return null;
    };
    assert.deepEqual(await ask(), [200, "hi", undefined]);
    assert.deepEqual(atRelease, [350, 950]);
  }
});

await test("Claude fails: the request counts, no tokens do, lock released", async () => {
  reset({ [ME]: count(), [ALL]: all() });
  claudeFails = true;
  assert.deepEqual(await ask(), [502, "model_failed", undefined]);
  assert.deepEqual(Object.fromEntries(server.docs), { [ME]: count({ minCount: 2, dayCount: 5 }), [ALL]: all() });
});

await test("two calls that overlap are both charged to the user", async () => {
  // The first call takes so long that the second one takes over its lock.
  reset({ [ME]: count(), [ALL]: all() });
  const fetchNow = globalThis.fetch;
  const answers: (() => void)[] = [];
  globalThis.fetch = (() => new Promise((r) => { answers.push(() => r(claudeAnswer())); })) as typeof fetch;
  const arrived = async (k: number) => { while (answers.length < k) await new Promise((r) => setImmediate(r)); };
  const first = ask();
  await arrived(1);
  server.docs.set(LOCK, lock(45));
  const second = ask();
  await arrived(2);
  answers[0]();
  await first;
  answers[1]();
  await second;
  globalThis.fetch = fetchNow;
  assert.equal(server.docs.get(ME).tokensDay, 400);
  assert.equal(server.docs.get(ALL).tokensDay, 1000);
});

console.log(`\n${n} passed`);
