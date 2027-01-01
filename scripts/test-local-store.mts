// Tests for the guest store (lib/store/local.ts) on top of the encrypted,
// cached storage (src/utils/storage.ts), with AsyncStorage and the keystore
// faked in memory. Run: npm test
import assert from "node:assert/strict";
// @ts-expect-error provided by scripts/test-loader.mjs
import AsyncStorage, { disk } from "@react-native-async-storage/async-storage";
import { createLocalStore } from "../lib/store/local.ts";

let n = 0;
const test = async (name: string, fn: () => Promise<void>) => {
  await fn();
  n++;
  console.log("ok -", name);
};
const P = "simplicare:";

// An old install: every day's adherence in one plaintext value.
const legacy: Record<string, Record<string, { taken: boolean; takenAtISO?: string }>> = {
  "2026-10-30": { "m1|08:00": { taken: true, takenAtISO: "2026-10-30T08:01:00.000Z" } },
  "2026-11-02": { "m1|08:00": { taken: true }, m2: { taken: true } },
  "2026-12-01": { "m2|20:00": { taken: false } },
};
disk.set(P + "adherence:local", JSON.stringify(legacy));
disk.set(P + "meds:local", JSON.stringify([{ id: "m1", createdAt: "2026-10-01" }, { id: "m2", createdAt: "2026-10-02" }]));

const store = createLocalStore();

await test("old adherence is kept when a split write fails", async () => {
  const setItem = AsyncStorage.setItem;
  for (const failing of ["adherence:local:2026-11", "adherence:local:months"]) {
    AsyncStorage.setItem = async (k: string, v: string) => {
      if (k === P + failing) throw new Error("disk full");
      return setItem(k, v);
    };
    await assert.rejects(store.adherence.listForDate("2026-11-02"), /Couldn't save/);
    assert.equal(disk.has(P + "adherence:local"), true);
    assert.equal(disk.has(P + "adherence:local:months"), false);
  }
  AsyncStorage.setItem = setItem;
});

await test("old single-value adherence is split into encrypted months", async () => {
  const all = await store.adherence.listForWindow("0000-01-01", "9999-12-31");
  assert.equal(all.length, 4);
  assert.deepEqual(
    all.find((r) => r.medId === "m2" && r.date === "2026-11-02"),
    { medId: "m2", date: "2026-11-02", time: undefined, taken: true, takenAtISO: undefined }
  );
  await store.adherence.listForDate("2026-10-30"); // let queued writes land
  assert.equal(disk.has(P + "adherence:local"), false);
  for (const m of ["2026-10", "2026-11", "2026-12"]) assert.match(disk.get(P + "adherence:local:" + m), /^enc1:/);
  assert.match(disk.get(P + "adherence:local:months"), /^enc1:/);
});

await test("listForDate and listForWindow only return their dates", async () => {
  assert.deepEqual((await store.adherence.listForDate("2026-11-02")).map((r) => r.medId).sort(), ["m1", "m2"]);
  assert.equal((await store.adherence.listForWindow("2026-11-01", "2026-12-31")).length, 3);
  assert.equal((await store.adherence.listForDate("2025-01-01")).length, 0);
});

await test("doses checked at the same time are all kept", async () => {
  const times = ["06:00", "07:00", "08:00", "09:00", "10:00", "11:00"];
  await Promise.all(times.map((time) => store.adherence.setTaken({ medId: "m1", date: "2026-12-31", time, taken: true })));
  const day = await store.adherence.listForDate("2026-12-31");
  assert.deepEqual(day.map((r) => r.time).sort(), times);
});

await test("a new month is written and indexed", async () => {
  await store.adherence.setTaken({ medId: "m1", date: "2027-01-01", time: "08:00", taken: true });
  assert.equal((await store.adherence.listForWindow("2027-01-01", "2027-01-31")).length, 1);
});

await test("what's on disk reads back in a fresh runtime", async () => {
  const fresh = await import("../src/utils/storage.ts?fresh");
  const months = await fresh.storage.get<string[]>("adherence:local:months", []);
  assert.deepEqual(months, ["2026-10", "2026-11", "2026-12", "2027-01"]);
  const dec = await fresh.storage.get<Record<string, Record<string, unknown>>>("adherence:local:2026-12", {});
  assert.equal(Object.keys(dec["2026-12-31"]).length, 6);
});

await test("removing a med drops its adherence in every month", async () => {
  await store.meds.remove("m1");
  const all = await store.adherence.listForWindow("0000-01-01", "9999-12-31");
  assert.deepEqual([...new Set(all.map((r) => r.medId))], ["m2"]);
  assert.deepEqual((await store.meds.list()).map((m) => m.id), ["m2"]);
});

await test("clearing a whole-day record leaves nothing behind", async () => {
  // "m2" on Nov 2 was saved without a time by an older version.
  await store.adherence.setTaken({ medId: "m2", date: "2026-11-02", taken: false });
  const own = (await store.adherence.listForDate("2026-11-02")).filter((r) => r.medId === "m2");
  assert.deepEqual(own.map((r) => r.taken), [false]);
});

await test("a set during an in-flight read wins over the stale disk value", async () => {
  const { storage } = await import("../src/utils/storage.ts");
  disk.set(P + "race", JSON.stringify("old"));
  const reading = storage.get("race", "");
  await storage.set("race", "new");
  assert.equal(await reading, "new");
  assert.equal(await storage.get("race", ""), "new");
});

await test("a burst of sets writes the newest value", async () => {
  const { storage } = await import("../src/utils/storage.ts");
  await Promise.all([1, 2, 3, 4, 5].map((v) => storage.set("burst", v)));
  const fresh = await import("../src/utils/storage.ts?burst");
  assert.equal(await fresh.storage.get("burst", 0), 5);
});

await test("an unreadable value throws for writers and is never cached", async () => {
  const { storage } = await import("../src/utils/storage.ts");
  disk.set(P + "bad", "enc1:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  assert.equal(await storage.get("bad", "fallback"), "fallback");
  await assert.rejects(storage.getStrict("bad", "fallback"));
  disk.set(P + "bad", JSON.stringify("recovered"));
  assert.equal(await storage.getStrict("bad", ""), "recovered");
});

console.log(`\n${n} passed`);
