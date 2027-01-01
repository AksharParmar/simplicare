// Tests for functions/chat/src/deleteAccount.js, run through the chat function.
// Run: node --experimental-strip-types --import ./scripts/test-loader.mjs scripts/test-account-deletion.mts
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const ENV = {
  DB_ID: "db", MEDS_COLLECTION_ID: "medsCol", ADHERENCE_COLLECTION_ID: "dosesCol", PHOTOS_BUCKET_ID: "photos",
  RL_DB_ID: "db", APPWRITE_FUNCTION_PROJECT_ID: "p", APPWRITE_API_KEY: "k",
};
Object.assign(process.env, ENV);
const { Databases, Query, Storage, Users } = await import("node-appwrite" as string);
const { default: chat } = await import("../functions/chat/src/main.js");

// --- A strict stand-in for Appwrite, on a clock of its own ---------------
// Every call takes `ms`, calls made together overlap, and a run is cut off 30 s
// after it starts. Like the real one: lists honour the limit and the user,
// and deleting something that isn't there is a 404.
type Row = { $id: string; userId: string };
type Call = { name: string; col?: string; id?: string };
const ME = "user-me", OTHER = "user-other";
const world = {
  ms: 100, now: 0, cutOffAt: Infinity, cutOff: () => {},
  cols: {} as Record<string, Map<string, Row>>,
  users: new Map<string, { photoFileId?: string }>(), files: new Set<string>(),
  calls: [] as Call[], lastStart: 0,
  fail: (_: Call): unknown => null, before: (_: Call) => {}, after: (_: Call) => {},
};
let timers: { at: number; run: () => void }[] = [];
let ticking = false;
function tick() {
  timers.sort((a, b) => a.at - b.at);
  const next = timers.shift();
  ticking = !!next;
  if (!next) return;
  if (next.at > world.cutOffAt) {
    timers = [];
    ticking = false;
    world.now = world.cutOffAt;
    return world.cutOff();
  }
  world.now = next.at;
  next.run();
  setImmediate(tick);
}
function after(ms: number, run: () => void) {
  timers.push({ at: world.now + ms, run });
  if (!ticking) { ticking = true; setImmediate(tick); }
}
Date.now = () => world.now;
globalThis.setTimeout = ((run: () => void, ms = 0) => after(ms, run)) as unknown as typeof setTimeout;

const appwriteError = (code: number, type: string) => Object.assign(new Error(type), { code, type });
const call = <T,>(c: Call, run: () => T) => new Promise<T>((resolve, reject) => {
  world.calls.push(c);
  world.lastStart = world.now;
  after(world.ms, () => {
    try {
      world.before(c);
      const e = world.fail(c);
      if (e) throw e;
      resolve(run());
      world.after(c);
    } catch (e) { reject(e); }
  });
});
const colOf = (db: string, col: string) => {
  if (db !== "db" || !world.cols[col]) throw appwriteError(404, "collection_not_found");
  return world.cols[col];
};
Query.equal = (key: string, value: string) => ({ equal: key, value });
Query.limit = (limit: number) => ({ limit });
Databases.prototype.listDocuments = (db: string, col: string, query: any[] = []) => call({ name: "list", col }, () => {
  let rows: any[] = [...colOf(db, col).values()];
  for (const q of query) if (q.equal) rows = rows.filter((r) => r[q.equal] === q.value);
  const limit = query.find((q) => q.limit)?.limit ?? 25;
  return { total: rows.length, documents: rows.slice(0, limit).map((r) => ({ ...r })) };
});
Databases.prototype.deleteDocument = (db: string, col: string, id: string) => call({ name: "delete", col, id }, () => {
  if (!colOf(db, col).delete(id)) throw appwriteError(404, "document_not_found");
});
Users.prototype.getPrefs = (id: string) => call({ name: "prefs", id }, () => {
  if (!world.users.has(id)) throw appwriteError(404, "user_not_found");
  return { ...world.users.get(id) };
});
Users.prototype.delete = (id: string) => call({ name: "deleteUser", id }, () => {
  if (!world.users.delete(id)) throw appwriteError(404, "user_not_found");
});
Storage.prototype.deleteFile = (bucket: string, id: string) => call({ name: "deletePhoto", id }, () => {
  if (bucket !== "photos") throw appwriteError(404, "storage_bucket_not_found");
  if (!world.files.delete(id)) throw appwriteError(404, "storage_file_not_found");
});

// --- Helpers --------------------------------------------------------------
const MEDS = ENV.MEDS_COLLECTION_ID, DOSES = ENV.ADHERENCE_COLLECTION_ID;
const limiterId = (user: string, key: string) => createHash("sha256").update(`${user}:${key}`).digest("hex").slice(0, 36);
const add = (col: string, $id: string, userId = ME) => world.cols[col].set($id, { $id, userId });
const mine = (col?: string) => (col ? [world.cols[col]] : [world.cols[MEDS], world.cols[DOSES]])
  .flatMap((rows) => [...rows.values()].filter((r) => r.userId === ME)).length;
const everyoneElse = () => JSON.stringify([
  Object.values(world.cols).map((rows) => [...rows.values()].filter((r) => r.userId !== ME)),
  world.users.get(OTHER), world.files.has("photo-other"),
]);

let logs: string[] = [];
let others = "";
function reset(meds: number, doses: number) {
  Object.assign(world, {
    ms: 100, now: 1_000_000, cols: { [MEDS]: new Map(), [DOSES]: new Map(), rate_limits: new Map() },
    users: new Map([[ME, { photoFileId: "photo-me" }], [OTHER, { photoFileId: "photo-other" }]]),
    files: new Set(["photo-me", "photo-other"]),
    fail: () => null, before: () => {}, after: () => {},
  });
  for (const [col, n] of [[MEDS, meds], [DOSES, doses]] as const) {
    // Another person's rows sit before, between and after this user's.
    for (let i = 0; i < n; i++) { add(col, `${col}-other-${i}`, OTHER); add(col, `${col}-${i}`); }
    for (let i = 0; i < 30; i++) add(col, `${col}-other-tail-${i}`, OTHER);
  }
  for (const user of [ME, OTHER]) for (const key of ["chat", "chat:lock", "scan-label"]) add("rate_limits", limiterId(user, key), user);
  others = everyoneElse();
}

/** One press of Delete. Also checks what must hold after every single press. */
type Press = { status: number; body: any; seconds: number; killed?: boolean };
async function press(run: (ctx: any) => Promise<any> = chat): Promise<Press> {
  const startedAt = world.now;
  logs = [];
  timers = [];
  world.calls = [];
  world.cutOffAt = startedAt + 30_000;
  const killed = new Promise<any>((resolve) => { world.cutOff = () => resolve({ status: 0, body: {}, killed: true }); });
  const answer = run({
    // Only the header says who is asking. An id in the request must be ignored.
    req: { headers: { "x-appwrite-user-id": ME }, bodyJson: { action: "delete-account", userId: OTHER } },
    res: { json: (body: any, status: number) => ({ status, body }) },
    log: (m: string) => logs.push(m),
    error: (m: string) => logs.push(m),
  });
  const out = await Promise.race([answer, killed]);
  if (out.body.ok) {
    assert.equal(out.status, 200);
    assert.deepEqual([mine(), world.users.has(ME), world.files.has("photo-me")], [0, false, false], "ok: true with data left");
  } else if (!out.killed) {
    assert.equal(out.status, 500);
    assert.deepEqual(Object.keys(out.body), ["ok", "_error"]);
    assert.equal(logs.length, 1, "one log line for a failure");
  }
  assert.equal(everyoneElse(), others, "someone else's data changed");
  assert.ok(!logs.join().includes(ME), "user id in the log");
  return { ...out, seconds: (world.now - startedAt) / 1000 };
}
const started = (name: string) => world.calls.filter((c) => c.name === name);
const refused = (p: Press, reason: string) => assert.deepEqual([p.status, p.body], [500, { ok: false, _error: reason }]);
const counters = () => [...world.cols.rate_limits.values()].filter((r) => r.userId === ME).length;
/** Stopped in a way the user can try again, and with no fresh AI budget. */
const stopped = (p: Press) => {
  refused(p, "delete_failed");
  assert.ok(world.users.has(ME), "user gone, can't try again");
  assert.equal(counters(), 3, "limiter counters were reset");
};

let n = 0;
const test = async (name: string, fn: () => void | Promise<void>) => { await fn(); n++; console.log("ok -", name); };

// --- Tests ----------------------------------------------------------------
await test("small account: everything goes, meds before doses, the user last", async () => {
  reset(3, 9);
  const p = await press();
  assert.deepEqual(p.body, { ok: true, deleted: { meds: 3, adherence: 9, photo: true } });
  assert.equal(counters(), 0);
  const order = started("delete").map((c) => c.col).filter((col) => col !== "rate_limits");
  assert.deepEqual(order, [...Array(3).fill(MEDS), ...Array(9).fill(DOSES)]);
  const at = world.calls.findIndex((c) => c.name === "deleteUser");
  const around = world.calls.slice(at - 2).filter((c) => c.col !== "rate_limits").map((c) => `${c.name} ${c.col ?? ""}`);
  assert.deepEqual(around, [`list ${MEDS}`, `list ${DOSES}`, "deleteUser ", `list ${MEDS}`, `list ${DOSES}`]);
  assert.deepEqual(logs, ["deleted account: 3 meds, 9 adherence, photo=true"]);
});

await test("nothing saved and no photo", async () => {
  reset(0, 0);
  world.users.set(ME, {});
  world.files.delete("photo-me");
  assert.deepEqual((await press()).body, { ok: true, deleted: { meds: 0, adherence: 0, photo: false } });
});

await test("a year of doses goes in one press, at most 20 deletes at a time", async () => {
  reset(5, 1095);
  let open = 0, most = 0;
  const del = Databases.prototype.deleteDocument;
  Databases.prototype.deleteDocument = (...args: unknown[]) => {
    most = Math.max(most, ++open);
    return del(...args).finally(() => open--);
  };
  const p = await press();
  Databases.prototype.deleteDocument = del;
  assert.equal(p.body.ok, true);
  assert.ok(p.seconds < 10, `${p.seconds} s`);
  assert.equal(most, 20);
});

await test("too many rows for one press: stops in time, the next ones carry on", async () => {
  reset(5, 5000);
  let presses = 0, before = mine(), p: Press;
  do {
    p = await press();
    presses++;
    assert.ok(!p.killed && p.seconds < 25, `${p.seconds} s`);
    if (!p.body.ok) {
      stopped(p);
      assert.match(logs[0], /out of time/);
      assert.ok(mine() < before - 2000, "no progress");
      before = mine();
    }
  } while (!p.body.ok && presses < 9);
  assert.equal(p.body.ok, true);
  assert.equal(presses, 2);
});

await test("no limit on how many rows, and every med goes before the first dose", async () => {
  reset(4_100, 30);
  world.ms = 1;
  assert.deepEqual((await press()).body, { ok: true, deleted: { meds: 4_100, adherence: 30, photo: true } });
  const order = started("delete").map((c) => c.col).filter((col) => col !== "rate_limits");
  assert.ok(order.lastIndexOf(MEDS) < order.indexOf(DOSES));
});

await test("nothing new starts after 24 s, however slow a call is", async () => {
  // A small account takes ten calls one after another. At each of these speeds
  // a later one is the first that would start at 24 s.
  for (let step = 1; step <= 9; step++) {
    reset(3, 9);
    world.ms = Math.ceil(24_000 / step);
    const startedAt = world.now;
    const p = await press();
    stopped(p);
    assert.ok(world.lastStart - startedAt < 24_000, `step ${step} started at ${world.lastStart - startedAt} ms`);
  }
});

await test("slow, but the user went in time: limiter cleanup doesn't hold up the answer", async () => {
  reset(3, 9);
  world.ms = 2_500;
  const p = await press();
  assert.equal(p.body.ok, true);
  assert.ok(p.seconds < 30, `${p.seconds} s`);
});

await test("cut off at 30 s, then tried again", async () => {
  reset(3, 400);
  world.before = (c) => { if (c.name === "delete" && c.id === `${DOSES}-150`) world.ms = 40_000; };
  const p = await press();
  assert.equal(p.killed, true);
  assert.ok(world.users.has(ME) && mine() > 0);
  world.before = () => {};
  world.ms = 100;
  assert.equal((await press()).body.ok, true);
});

await test("one row that never deletes: all the others go, the account stays", async () => {
  for (const col of [MEDS, DOSES]) {
    reset(150, 250);
    world.fail = (c) => c.name === "delete" && c.id === `${col}-7` ? appwriteError(500, "server_error") : null;
    stopped(await press());
    assert.equal(mine(col), 1);
    assert.match(logs[0], new RegExp(`1 \\w+ rows would not delete \\(${col}-7\\).*failed deletes \\(first: server_error\\)`));
    world.fail = () => null;
    assert.equal((await press()).body.ok, true);
  }
});

await test("the function may not delete something (401): that is not 'already deleted'", async () => {
  for (const name of ["deletePhoto", "delete", "deleteUser"]) {
    reset(3, 9);
    world.fail = (c) => c.name === name ? appwriteError(401, "general_unauthorized_scope") : null;
    stopped(await press());
  }
});

await test("every row fails: stops after one round", async () => {
  for (const col of [MEDS, DOSES]) {
    reset(3, 250);
    world.fail = (c) => c.name === "delete" && c.col === col ? appwriteError(500, "server_error") : null;
    stopped(await press());
    assert.equal(started("delete").filter((c) => c.col === col).length, col === MEDS ? 3 : 100);
    assert.equal(mine(DOSES), 250);
  }
});

await test("a delete that is told to slow down is tried again", async () => {
  reset(3, 30);
  let told = 0;
  world.fail = (c) => c.name === "delete" && c.id === `${DOSES}-7` && !told++ ? appwriteError(429, "too_many_requests") : null;
  assert.equal((await press()).body.ok, true);
  assert.match(logs[0], /30 adherence, photo=true, 1 failed deletes \(first: too_many_requests\)/);
});

await test("a list that fails stops it", async () => {
  for (const col of [MEDS, DOSES]) {
    reset(3, 9);
    world.fail = (c) => c.name === "list" && c.col === col ? appwriteError(503, "down") : null;
    stopped(await press());
  }
});

await test("a missing setting: refused with nothing deleted", async () => {
  const keys = { DB_ID: ["DB_ID", "RL_DB_ID"], meds: ["MEDS_COLLECTION_ID"], doses: ["ADHERENCE_COLLECTION_ID"], photos: ["PHOTOS_BUCKET_ID"], project: ["APPWRITE_FUNCTION_PROJECT_ID"], key: ["APPWRITE_API_KEY"] };
  for (const [name, unset] of Object.entries(keys)) {
    for (const k of unset) delete process.env[k];
    // The settings are read once, at import, so load a fresh copy.
    const { handleDeleteAccount } = await import(`../functions/chat/src/deleteAccount.js?without=${name}`);
    const run = (ctx: any) => handleDeleteAccount({ ...ctx, userId: ME });
    reset(3, 9);
    refused(await press(run), "server_misconfigured");
    assert.deepEqual(world.calls.map((c) => c.name), name === "photos" ? ["prefs"] : [], name);
    assert.deepEqual([mine(), world.users.has(ME), world.files.has("photo-me")], [12, true, true], name);
    if (name === "photos") {
      // No photo, so the missing bucket doesn't matter.
      world.users.set(ME, {});
      world.files.delete("photo-me");
      assert.equal((await press(run)).body.ok, true);
    }
    Object.assign(process.env, ENV);
  }
});

await test("photo: already gone is fine, any other failure stops before the rows", async () => {
  reset(3, 9);
  world.files.delete("photo-me");
  assert.equal((await press()).body.ok, true);

  for (const e of [appwriteError(500, "server_error"), appwriteError(404, "storage_bucket_not_found")]) {
    reset(3, 9);
    world.fail = (c) => c.name === "deletePhoto" ? e : null;
    stopped(await press());
    assert.equal(mine(), 12);
    world.fail = () => null;
    assert.equal((await press()).body.ok, true);
  }
});

await test("prefs can't be read, so the photo is unknown: stops before the rows", async () => {
  reset(3, 9);
  world.fail = (c) => c.name === "prefs" ? appwriteError(500, "server_error") : null;
  stopped(await press());
  assert.deepEqual([mine(), world.files.has("photo-me")], [12, true]);
});

await test("deleting the user fails: not ok, and the next press finishes", async () => {
  reset(3, 9);
  world.fail = (c) => c.name === "deleteUser" ? appwriteError(500, "server_error") : null;
  stopped(await press());
  world.fail = () => null;
  assert.equal((await press()).body.ok, true);
});

await test("the user goes but the answer is an error: asks again, then finishes", async () => {
  reset(3, 9);
  let answered = false;
  world.fail = (c) => {
    if (c.name !== "deleteUser" || answered) return null;
    answered = true;
    world.users.delete(ME);
    return appwriteError(500, "server_error");
  };
  assert.equal((await press()).body.ok, true);
});

await test("limiter cleanup fails: still deleted", async () => {
  reset(3, 9);
  world.fail = (c) => c.col === "rate_limits" ? appwriteError(500, "server_error") : null;
  assert.equal((await press()).body.ok, true);
});

await test("another phone saves a med and a dose while doses are being deleted", async () => {
  reset(3, 9);
  let atUserDelete = -1;
  world.after = (c) => {
    if (c.id === `${DOSES}-8`) add(MEDS, "late-med");
    if (c.id === "late-med") add(DOSES, "late-dose");
  };
  world.before = (c) => { if (c.name === "deleteUser") atUserDelete = mine(); };
  const p = await press();
  assert.deepEqual(p.body, { ok: true, deleted: { meds: 4, adherence: 10, photo: true } });
  assert.equal(atUserDelete, 0);
});

await test("another phone saves just before, and just after, the user is deleted", async () => {
  for (const when of ["before", "after"] as const) {
    reset(3, 9);
    world[when] = (c) => { if (c.name === "deleteUser") { add(MEDS, "late-med"); add(DOSES, "late-dose"); } };
    assert.deepEqual((await press()).body, { ok: true, deleted: { meds: 4, adherence: 10, photo: true } });
  }
});

await test("the last sweep meets a failure: keeps trying while there is time", async () => {
  reset(3, 9);
  let downUntil = 0;
  world.after = (c) => { if (c.name === "deleteUser") { add(DOSES, "late-dose"); downUntil = world.now + 2_000; } };
  world.fail = () => world.now < downUntil ? appwriteError(503, "down") : null;
  assert.equal((await press()).body.ok, true);
});

await test("a row outlives the user: never called deleted, and the log says which row", async () => {
  reset(3, 9);
  world.after = (c) => { if (c.name === "deleteUser") { add(MEDS, "late-med"); add(DOSES, "late-dose"); } };
  world.fail = (c) => c.id === "late-med" ? appwriteError(500, "server_error") : null;
  const p = await press();
  refused(p, "rows_left");
  assert.ok(p.seconds < 28, `${p.seconds} s`);
  assert.ok(started("delete").filter((c) => c.id === "late-med").length < 50, "no pause between tries");
  assert.deepEqual([mine(MEDS), mine(DOSES), world.users.has(ME)], [1, 0, false]);
  assert.match(logs[0], /ROWS MAY BE LEFT.*meds rows would not delete \(late-med\)/);
});

await test("can't check after the user is gone: not called deleted", async () => {
  reset(3, 9);
  world.after = (c) => { if (c.name === "deleteUser") world.fail = () => appwriteError(503, "down"); };
  refused(await press(), "rows_left");
  assert.match(logs[0], /ROWS MAY BE LEFT.*down/);
});

await test("Appwrite stops answering after the user is gone: still answers in time, and says so", async () => {
  reset(3, 9);
  world.after = (c) => { if (c.name === "deleteUser") world.ms = 60_000; };
  const p = await press();
  refused(p, "rows_left");
  assert.ok(p.seconds < 29, `${p.seconds} s`);
  assert.match(logs[0], /ROWS MAY BE LEFT.*no answer in time/);
});

await test("two presses at once: both finish, nothing is left", async () => {
  for (const gap of [0, 50, 250, 900, 1_250]) {
    reset(30, 300);
    let second: any;
    const p = await press(async (ctx) => {
      const first = chat(ctx);
      await new Promise((r) => setTimeout(r, gap));
      second = chat(ctx);
      const answers = await Promise.all([first, second]);
      assert.deepEqual(answers.map((a: any) => a.body.ok), [true, true], `${gap} ms apart`);
      return answers[1];
    });
    assert.equal(p.body.ok, true);
  }
});

await test("a call that starts after the user is gone still sweeps and says so", async () => {
  reset(0, 0);
  world.users.delete(ME);
  world.files.delete("photo-me");
  add(DOSES, "late-dose");
  assert.deepEqual((await press()).body, { ok: true, deleted: { meds: 0, adherence: 1, photo: false } });
});

console.log(`\n${n} passed`);
