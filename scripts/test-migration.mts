// Tests for moving a guest's meds into an account (lib/migration.ts) against a
// fake Appwrite. The fake checks on every request that no med or dose is
// missing from both places. Run: npm test
import assert from "node:assert/strict";
import { register } from "node:module";

const USER = "user-one";
const MED = "20-letter-med-col-id";
const DOSE = "20-letter-dose-colid";

type Row = Record<string, any>;
type Change = { action: string; collectionId: string; documentId: string; data: Row };
const failure = (code: number, message: string) => Object.assign(new Error(message), { code });

// The fake server. `perMinute` caps each kind of writing request like the real
// one does. `onRequest` runs when a request arrives, and what it returns runs
// once the server is done, before the answer goes out. Both may throw.
const server = {
  rows: new Map<string, Row>(),
  perMinute: 120,
  transactions: true,
  requests: [] as string[],
  session: "",
  onRequest: undefined as undefined | ((nth: number, kind: string, changes: Change[]) => unknown),
};
const open = new Map<string, Change[]>();

// Waits and requests move this clock, so no test really waits.
let now = Date.parse("2027-01-01T12:00:00.000Z");
Date.now = () => now;
globalThis.setTimeout = ((fn: () => void, ms = 0) => {
  now += ms;
  setImmediate(fn);
}) as unknown as typeof setTimeout;

let usedThisMinute: Record<string, number> = {};
let minute = 0;
async function request<T>(kind: string, changes: Change[], run: () => T): Promise<T> {
  now += 100;
  if (minute !== Math.floor(now / 60_000)) [minute, usedThisMinute] = [Math.floor(now / 60_000), {}];
  server.requests.push(kind);
  await assertNothingLost();
  const answer = (await server.onRequest?.(server.requests.length, kind, changes)) as undefined | (() => unknown);
  if (kind !== "list" && kind !== "get") {
    usedThisMinute[kind] = (usedThisMinute[kind] ?? 0) + 1;
    if (usedThisMinute[kind] > server.perMinute) throw failure(429, "Rate limit exceeded");
  }
  const out = structuredClone(run());
  await answer?.();
  return out;
}

const key = (c: { collectionId: string; documentId: string }) => `${c.collectionId}/${c.documentId}`;
function apply(changes: Change[]) {
  const next = new Map(server.rows);
  for (const c of changes) {
    assert.ok(c.documentId.length <= 36, `id too long: ${c.documentId}`);
    const old = next.get(key(c));
    if (c.action === "create" && old) throw failure(409, "Already exists");
    if (c.action === "update" && !old) throw failure(404, "Not found");
    next.set(key(c), { ...old, ...c.data, $id: c.documentId, collectionId: c.collectionId });
  }
  server.rows = next;
}

class Databases {
  listDocuments(_db: string, collectionId: string, queries: string[]) {
    return request("list", [], () => {
      let rows = [...server.rows.values()].filter((r) => r.collectionId === collectionId);
      let limit = 25;
      for (const [method, a, v] of queries.map((q) => JSON.parse(q))) {
        if (method === "equal") rows = rows.filter((r) => r[a] === v);
        else if (method === "from") rows = rows.filter((r) => r[a] >= v);
        else if (method === "to") rows = rows.filter((r) => r[a] <= v);
        else if (method === "after") rows = rows.slice(rows.findIndex((r) => r.$id === a) + 1);
        else if (method === "limit") limit = a;
      }
      return { documents: rows.slice(0, limit) };
    });
  }
  getDocument(_db: string, collectionId: string, documentId: string) {
    return request("get", [], () => {
      const row = server.rows.get(key({ collectionId, documentId }));
      if (!row) throw failure(404, "Not found");
      return row;
    });
  }
  createDocument(_db: string, collectionId: string, documentId: string, data: Row, $permissions?: string[]) {
    const change = { action: "create", collectionId, documentId, data: { ...data, $permissions } };
    return request("create", [change], () => apply([change]));
  }
  updateDocument(_db: string, collectionId: string, documentId: string, data: Row) {
    const change = { action: "update", collectionId, documentId, data };
    return request("update", [change], () => apply([change]));
  }
  createTransaction() {
    return request("begin", [], () => {
      if (!server.transactions) throw failure(404, "Route not found");
      const $id = `tx${open.size}`;
      open.set($id, []);
      return { $id };
    });
  }
  createOperations({ transactionId, operations }: { transactionId: string; operations: Change[] }) {
    return request("stage", operations, () => {
      assert.ok(operations.length <= 100, "over 100 rows in a transaction");
      open.get(transactionId)!.push(...structuredClone(operations));
    });
  }
  updateTransaction({ transactionId, commit }: { transactionId: string; commit?: boolean }) {
    const changes = open.get(transactionId)!;
    return request("commit", changes, () => {
      if (!commit) return { status: "failed" };
      apply(changes);
      return { status: "committed" };
    });
  }
}
class Account {
  async createEmailPasswordSession(user: string, password: string) {
    if (server.session) throw Object.assign(failure(401, "A session is active"), { type: "user_session_already_exists" });
    if (password !== "right") throw Object.assign(failure(401, "Wrong password"), { type: "user_invalid_credentials" });
    server.session = user;
  }
  async deleteSession() {
    if (!server.session) throw failure(401, "Nobody is signed in");
    server.session = "";
  }
}
let ids = 0;
const query = (method: string) => (a: unknown, v: unknown) => JSON.stringify([method, a, v]);
const client = { setEndpoint() {}, setProject() {}, setPlatform() {} };
(globalThis as any).fakeAppwrite = {
  Account,
  Client: class { constructor() { Object.assign(this, client); } },
  Databases,
  Functions: class {},
  Storage: class {},
  ID: { unique: () => `cloud${String(++ids).padStart(15, "0")}` },
  Permission: Object.fromEntries(["read", "write", "update", "delete"].map((p) => [p, (who: string) => `${p}(${who})`])),
  Role: { user: (id: string) => `user:${id}` },
  Query: {
    equal: query("equal"), greaterThanEqual: query("from"), lessThanEqual: query("to"),
    cursorAfter: query("after"), limit: query("limit"), orderDesc: query("order"),
  },
};
const names = Object.keys((globalThis as any).fakeAppwrite).join(", ");
register("data:text/javascript," + encodeURIComponent(`
export const resolve = (spec, ctx, next) =>
  spec === "react-native-appwrite" ? { url: "fake-appwrite:", shortCircuit: true } : next(spec, ctx);
export const load = (url, ctx, next) =>
  url === "fake-appwrite:"
    ? { format: "module", source: "export const { ${names} } = globalThis.fakeAppwrite;", shortCircuit: true }
    : next(url, ctx);`));
(globalThis as any).__DEV__ = false;
for (const k of ["ENDPOINT", "PROJECT_ID", "PLATFORM", "DB_ID"]) process.env[`EXPO_PUBLIC_APPWRITE_${k}`] = "test";
process.env.EXPO_PUBLIC_APPWRITE_MEDS_COLLECTION_ID = MED;
process.env.EXPO_PUBLIC_APPWRITE_ADHERENCE_COLLECTION_ID = DOSE;

// A new copy of the module, as after the app was closed and opened again.
const reopenApp = async () => (await import(`../lib/migration.ts?${++ids}`)) as typeof import("../lib/migration.ts");
let { countLocalMeds, migrateLocalToCloud } = await reopenApp();
const { account } = await import("../lib/appwrite.ts");
const { withSession } = await import("../lib/start-session.ts");
const { clearLocalAdherence, createLocalStore } = await import("../lib/store/local.ts");
const { storage } = await import("../src/utils/storage.ts");
const { default: disk } = await import("@react-native-async-storage/async-storage");
const phone = createLocalStore();

// What the person recorded: med name -> dose -> "taken at", or null if not taken.
let history: Record<string, Record<string, string | null>> = {};

// Each med is whole in the account, or else whole on the phone.
async function assertNothingLost(user = USER) {
  const account = accountOf(user);
  const meds = await phone.meds.list();
  const doses = await phone.adherence.listForWindow("0000", "9999");
  for (const [name, recorded] of Object.entries(history)) {
    if (account[name]) {
      assert.deepEqual(account[name], recorded, `${name} in the account`);
      continue;
    }
    const med = meds.find((m) => m.name === name);
    assert.ok(med, `${name} is gone from the phone and not in the account`);
    const kept = doses.filter((d) => d.medId === med.id);
    assert.deepEqual(byDose(kept), recorded, `${name} on the phone`);
  }
}
const byDose = (rows: Row[]) => {
  const out: Record<string, string | null> = {};
  for (const r of rows) {
    const dose = `${r.date} ${r.time ?? ""}`;
    assert.ok(!(dose in out), `${dose} is there twice`);
    assert.ok(r.taken || !r.takenAtISO, "a dose not taken has no time");
    out[dose] = r.taken ? r.takenAtISO : null;
  }
  return out;
};
function accountOf(user: string) {
  const rows = [...server.rows.values()].filter((r) => r.userId === user);
  for (const r of rows) {
    assert.deepEqual([...r.$permissions].sort(), ["delete", "read", "update", "write"].map((p) => `${p}(user:${user})`));
  }
  const out: Record<string, Record<string, string | null>> = {};
  for (const med of rows.filter((r) => r.collectionId === MED)) {
    assert.ok(!(med.name in out), `${med.name} is there twice`);
    out[med.name] = byDose(rows.filter((r) => r.collectionId === DOSE && r.medId === med.$id));
  }
  return out;
}

const CREATED = "2025-03-01T09:00:00.000Z";
// A guest with these meds, each with this many doses, two a day. Every fifth
// wasn't taken. "Old" has one a day in the format from before doses had times.
async function guest(doses: Record<string, number>) {
  Object.assign(server, { rows: new Map(), perMinute: 120, transactions: true, requests: [], onRequest: undefined });
  history = {};
  now = Math.ceil(now / 60_000) * 60_000; // a fresh minute, so a full allowance
  await clearLocalAdherence();
  await storage.set("meds:local:cloud-ids", {});
  const months: Record<string, Record<string, Row>> = {};
  for (const [name, count] of Object.entries(doses)) {
    history[name] = {};
    for (let i = 0; i < count; i++) {
      const old = name === "Old";
      const date = new Date(Date.UTC(2026, 11, 31 - (old ? i : i >> 1))).toISOString().slice(0, 10);
      const time = old ? "" : i % 2 ? "20:00" : "08:00";
      const takenAtISO = i % 5 ? `${date}T${time || "12:00"}:30.000Z` : undefined;
      const day = ((months[date.slice(0, 7)] ??= {})[date] ??= {});
      day[old ? `med_${name}` : `med_${name}|${time}`] = { taken: Boolean(takenAtISO), takenAtISO };
      history[name][`${date} ${time}`] = takenAtISO ?? null;
    }
  }
  for (const [month, map] of Object.entries(months)) await storage.set(`adherence:local:${month}`, map);
  await storage.set("adherence:local:months", Object.keys(months).sort());
  await storage.set("meds:local", Object.keys(doses).map((name) => ({
    id: `med_${name}`, userId: "local", name, dosage: "10 mg", frequency: "twice daily", timeHHmm: "08:00",
    times: ["08:00", "20:00"], timeOfDayISO: CREATED, notify: true, createdAt: CREATED,
  })));
}
async function assertAllMoved(user = USER) {
  assert.deepEqual(accountOf(user), history);
  assert.equal(await countLocalMeds(), 0);
  assert.deepEqual(await phone.adherence.listForWindow("0000", "9999"), []);
}

let n = 0;
const test = async (name: string, fn: () => Promise<void>) => {
  await fn();
  n++;
  console.log("ok -", name);
};

await test("a year of history moves whole, in few requests", async () => {
  await guest({ A: 730, B: 700, Old: 365, New: 0 });
  assert.deepEqual(await migrateLocalToCloud(USER), { medsMigrated: 4, adherenceMigrated: 1436, partial: false });
  await assertAllMoved();
  assert.equal(server.requests.length, 63);
  assert.equal([...server.rows.values()].find((r) => r.name === "A")!.createdAt, CREATED);
  assert.equal(await migrateLocalToCloud(USER), null);
});

await test("at the request limit it waits for the next minute and goes on", async () => {
  await guest({ A: 365, B: 365 });
  server.perMinute = 5;
  assert.equal((await migrateLocalToCloud(USER))!.partial, false);
  await assertAllMoved();
});

await test("when the limit never lifts it stops, and the phone keeps everything", async () => {
  await guest({ A: 150, B: 3 });
  server.perMinute = 0;
  const start = now;
  assert.deepEqual(await migrateLocalToCloud(USER), { medsMigrated: 0, adherenceMigrated: 0, partial: true });
  assert.ok(now - start < 120_000, `took ${now - start} ms`);
  assert.deepEqual(accountOf(USER), {});
  assert.equal(await countLocalMeds(), 2);
  await assertNothingLost();
});

// Cuts the move short at every single request, before the server has it and
// after, with the app closed for good or only the answer lost.
for (const transactions of [true, false]) {
  const how = transactions ? "" : " (server without transactions)";
  const meds: Record<string, number> = transactions ? { A: 250, B: 3 } : { A: 4, B: 3 };
  for (const closed of [true, false]) {
    const what = closed ? "the app closing" : "a lost answer";
    await test(`${what} at any request loses and doubles nothing${how}`, async () => {
      for (const reached of [true, false]) {
        for (let at = 1, done = false; !done; at++) {
          await guest(meds);
          server.transactions = transactions;
          let cut!: () => void;
          const appClosed = new Promise<"closed">((r) => (cut = () => r("closed")));
          const fail = () => {
            if (!closed) throw failure(0, "Network request failed");
            cut();
            return new Promise(() => {});
          };
          server.onRequest = (nth) => (nth !== at ? undefined : reached ? fail : fail());
          const result = await Promise.race([migrateLocalToCloud(USER), appClosed]);
          await assertNothingLost();
          done = server.requests.length < at;
          if (result !== "closed") assert.equal(result!.partial, false);
          else {
            server.onRequest = undefined;
            ({ countLocalMeds, migrateLocalToCloud } = await reopenApp());
            assert.equal((await migrateLocalToCloud(USER))!.partial, false);
          }
          await assertAllMoved();
        }
      }
    });
  }
}

await test("a med the server refuses stays on the phone, and the others move", async () => {
  await guest({ A: 3, Bad: 120, C: 3 });
  server.onRequest = (_, kind, changes) => {
    if (kind !== "begin" && changes.some((c) => c.data.name === "Bad")) throw failure(400, "Invalid document");
  };
  assert.deepEqual(await migrateLocalToCloud(USER), { medsMigrated: 2, adherenceMigrated: 4, partial: true });
  assert.deepEqual(Object.keys(accountOf(USER)).sort(), ["A", "C"]);
  assert.deepEqual((await phone.meds.list()).map((m) => m.name), ["Bad"]);
  await assertNothingLost();
  server.onRequest = undefined;
  assert.equal((await migrateLocalToCloud(USER))!.medsMigrated, 1);
  await assertAllMoved();
});

await test("without transactions, a long history moves over a few sign-ins", async () => {
  await guest({ A: 365, B: 365 });
  server.transactions = false;
  let signIns = 1;
  while ((await migrateLocalToCloud(USER))!.partial) assert.ok(++signIns < 9, "never finishes");
  assert.ok(signIns > 1);
  await assertAllMoved();
});

await test("a dose changed on the phone after half a move arrives as changed", async () => {
  await guest({ A: 250 });
  server.onRequest = (nth) => {
    if (nth > 3) throw failure(0, "Network request failed");
  };
  assert.equal((await migrateLocalToCloud(USER))!.partial, true);
  const sent = [...server.rows.values()].find((r) => r.taken)!;
  await phone.adherence.setTaken({ medId: "med_A", date: sent.date, time: sent.time, taken: false });
  history.A[`${sent.date} ${sent.time}`] = null;
  server.onRequest = undefined;
  assert.equal((await migrateLocalToCloud(USER))!.partial, false);
  await assertAllMoved();
});

await test("a dose changed in the account since isn't undone by the phone's old copy", async () => {
  await guest({ A: 5 });
  // The last answer never comes, so the phone can't know it was all stored.
  let stored = false;
  server.onRequest = (_, kind) => {
    if (stored) throw failure(0, "Network request failed");
    return () => {
      if (kind !== "commit") return;
      stored = true;
      throw failure(0, "Network request failed");
    };
  };
  assert.equal((await migrateLocalToCloud(USER))!.partial, true);
  assert.equal(await countLocalMeds(), 1);
  server.onRequest = undefined;
  const unticked = [...server.rows.values()].find((r) => r.taken)!;
  Object.assign(unticked, { taken: false, takenAtISO: null });
  history.A[`${unticked.date} ${unticked.time}`] = null;
  assert.equal((await migrateLocalToCloud(USER))!.partial, false);
  await assertAllMoved();
});

await test("a dose marked from a reminder during the move isn't lost", async () => {
  await guest({ A: 5 });
  history = {};
  let once = true;
  server.onRequest = (_, kind) => async () => {
    if (kind !== "commit" || !once) return;
    once = false;
    // One dose that had been marked not taken, and one from today.
    for (const date of ["2026-12-31", "2027-01-01"]) await phone.adherence.setTaken({ medId: "med_A", date, time: "08:00", taken: true });
  };
  assert.deepEqual(await migrateLocalToCloud(USER), { medsMigrated: 1, adherenceMigrated: 6, partial: false });
  const { A } = accountOf(USER);
  assert.ok(A["2026-12-31 08:00"] && A["2027-01-01 08:00"]);
  assert.equal(Object.keys(A).length, 6);
});

await test("half a move into one account doesn't get in the way of another", async () => {
  await guest({ A: 250 });
  server.onRequest = (nth) => {
    if (nth > 3) throw failure(0, "Network request failed");
  };
  assert.equal((await migrateLocalToCloud("user-two"))!.partial, true);
  assert.deepEqual(accountOf("user-two"), {});
  server.onRequest = undefined;
  assert.equal((await migrateLocalToCloud(USER))!.partial, false);
  await assertAllMoved();
});

await test("a med added during the move stays on the phone with its doses", async () => {
  await guest({ A: 3 });
  const added = { name: "Late", dosage: "5 mg", frequency: "once daily", timeHHmm: "08:00", timeOfDayISO: CREATED };
  server.onRequest = (_, kind) => async () => {
    if (kind !== "commit") return;
    const { id } = await phone.meds.create(added);
    await phone.adherence.setTaken({ medId: id, date: "2027-01-01", time: "08:00", taken: true });
  };
  assert.deepEqual(await migrateLocalToCloud(USER), { medsMigrated: 1, adherenceMigrated: 2, partial: true });
  assert.deepEqual((await phone.meds.list()).map((m) => m.name), ["Late"]);
  assert.equal((await phone.adherence.listForWindow("0000", "9999")).length, 1);
  server.onRequest = undefined;
  assert.equal((await migrateLocalToCloud(USER))!.partial, false);
  assert.deepEqual(Object.keys(accountOf(USER)).sort(), ["A", "Late"]);
  assert.equal(Object.keys(accountOf(USER).Late).length, 1);
});

await test("two moves started at once don't double anything", async () => {
  await guest({ A: 250, B: 3 });
  const [first, second] = await Promise.all([migrateLocalToCloud(USER), migrateLocalToCloud(USER)]);
  assert.equal(first!.medsMigrated, 2);
  assert.equal(second, null);
  await assertAllMoved();
});

await test("a move that fails doesn't stop the next one", async () => {
  await guest({ A: 3 });
  const { setStrict } = storage;
  storage.setStrict = async () => {
    storage.setStrict = setStrict;
    throw new Error("disk full");
  };
  const failed = assert.rejects(migrateLocalToCloud(USER), /disk full/);
  assert.equal((await migrateLocalToCloud(USER))!.partial, false);
  await failed;
  await assertAllMoved();
});

await test("meds the phone couldn't remove aren't added a second time", async () => {
  await guest({ A: 3 });
  const { setItem } = disk;
  disk.setItem = async (key, value) => {
    if (key.endsWith("meds:local")) throw new Error("disk full");
    await setItem(key, value);
  };
  await assert.rejects(migrateLocalToCloud(USER), /Couldn't save/);
  disk.setItem = setItem;
  assert.equal(await countLocalMeds(), 1);
  assert.equal((await migrateLocalToCloud(USER))!.partial, false);
  await assertAllMoved();
});

const signIn = (user: string, password = "right", open = async () => {}) =>
  withSession(() => account.createEmailPasswordSession(user, password), open);

await test("the app closing during a sign-in doesn't block the next one", async () => {
  await signIn("one");
  await signIn("two");
  assert.equal(server.session, "two");
  await account.deleteSession("current");
  await assert.rejects(signIn("one", "wrong"), /Wrong password/);
});

await test("a second sign-in can't end the session of one that isn't done", async () => {
  let finish!: () => void;
  const first = signIn("one", "right", () => new Promise((resolve) => (finish = resolve)));
  for (const password of ["right", "wrong"]) {
    await assert.rejects(signIn("two", password), { type: "user_session_already_exists" });
  }
  // The server's answer to this one comes after the first is done.
  const slow = async () => {
    await first;
    await account.createEmailPasswordSession("two", "wrong");
  };
  const late = assert.rejects(withSession(slow, async () => {}), { type: "user_session_already_exists" });
  finish();
  await late;
  assert.equal(server.session, "one");
  const offline = async () => {
    throw new Error("offline");
  };
  await assert.rejects(signIn("two", "right", offline), /offline/);
  await signIn("one");
  assert.equal(server.session, "one");
});

await test("nothing is sent when the phone can't save the new ids", async () => {
  await guest({ A: 3 });
  const { setStrict } = storage;
  storage.setStrict = async () => {
    throw new Error("disk full");
  };
  await assert.rejects(migrateLocalToCloud(USER), /disk full/);
  storage.setStrict = setStrict;
  assert.equal(server.requests.length, 0);
  await assertNothingLost();
});

console.log(`\n${n} tests passed`);
