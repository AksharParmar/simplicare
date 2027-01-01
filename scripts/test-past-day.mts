// Tests for lib/past-day.ts, and for saving its changes to an account. Run: npm test
import assert from "node:assert/strict";
import { register } from "node:module";
import { type DoseWrite, pastDoses, writesFor } from "../lib/past-day.ts";

const dose = (id: string, timeHHmm: string) => ({ key: `${id}@${timeHHmm}`, med: { id }, timeHHmm, timeLabel: timeHHmm, group: "morning" }) as never;
const done = (o: Record<string, string[]>) => new Map(Object.entries(o).map(([id, t]) => [id, new Set(t)]));
// What's recorded after saving the writes, the way the store and `indexTaken` see it.
const save = (d: Map<string, Set<string>>, id: string, writes: DoseWrite[]) => {
  const times = new Set(d.get(id));
  for (const w of writes) times[w.taken ? "add" : "delete"](w.time ?? "*");
  return new Map(d).set(id, times);
};
const checked = (doses: never[], d: Map<string, Set<string>>) => pastDoses(doses, d).map((p) => p.taken);
let n = 0;
const test = async (name: string, fn: () => void | Promise<void>) => { await fn(); n++; console.log("ok -", name); };

const twice = [dose("a", "08:00"), dose("a", "20:00")];

await test("a forgotten dose can be checked", () => {
  const before = done({ a: ["08:00"] });
  const day = pastDoses(twice, before);
  assert.deepEqual(day.map((d) => d.taken), [true, false]);
  const writes = writesFor(day[1], day, before);
  assert.deepEqual(writes, [{ time: "20:00", taken: true }]);
  assert.deepEqual(checked(twice, save(before, "a", writes)), [true, true]);
});

await test("a dose checked by mistake can be unchecked, leaving the other alone", () => {
  const before = done({ a: ["08:00", "20:00"] });
  const day = pastDoses(twice, before);
  const writes = writesFor(day[0], day, before);
  assert.deepEqual(writes, [{ time: "08:00", taken: false }]);
  assert.deepEqual(checked(twice, save(before, "a", writes)), [false, true]);
});

await test("a day with no records, and other meds' records, leave doses unchecked", () => {
  assert.deepEqual(pastDoses(twice).map((d) => d.taken), [false, false]);
  assert.deepEqual(checked(twice, done({ b: ["08:00"] })), [false, false]);
});

await test("a record from before the time was edited still counts, and can be cleared", () => {
  const before = done({ a: ["07:00"] });
  const day = pastDoses(twice, before);
  assert.deepEqual(day.map((d) => d.taken), [true, false]);
  const writes = writesFor(day[0], day, before);
  assert.deepEqual(writes, [{ time: "07:00", taken: false }]);
  assert.deepEqual(checked(twice, save(before, "a", writes)), [false, false]);
});

await test("unchecking with an extra old record doesn't leave the box checked", () => {
  const once = [dose("a", "09:00")];
  const before = done({ a: ["08:00", "09:00"] });
  const day = pastDoses(once, before);
  assert.deepEqual(checked(once, save(before, "a", writesFor(day[0], day, before))), [false]);
});

await test("unchecking one dose of a whole-day record keeps the others", () => {
  for (const before of [done({ a: ["*"] }), done({ a: ["*", "08:00"] }), done({ a: ["*", "20:00"] })]) {
    const day = pastDoses(twice, before);
    assert.deepEqual(day.map((d) => d.taken), [true, true]);
    const writes = writesFor(day[0], day, before);
    assert.deepEqual(writes[0], { taken: false });
    assert.deepEqual(checked(twice, save(before, "a", writes)), [false, true]);
  }
});

await test("every check and uncheck changes that dose and nothing else", () => {
  const doses = [dose("a", "08:00"), dose("a", "14:00"), dose("a", "20:00"), dose("b", "08:00")];
  const times = ["*", "07:00", "08:00", "14:00", "20:00", "21:00"];
  for (let bits = 0; bits < 1 << times.length; bits++) {
    const before = done({ a: times.filter((_, i) => bits & (1 << i)), b: ["08:00"] });
    const day = pastDoses(doses, before);
    day.forEach((d, i) => {
      const after = checked(doses, save(before, d.med.id, writesFor(d, day, before)));
      assert.deepEqual(after, day.map((x, j) => (j === i ? !x.taken : x.taken)), `${[...before.get("a")!]} toggling ${d.key}`);
    });
  }
});

// The same round trip for an account: the real cloud code, with a list of rows
// standing in for Appwrite.
type Row = { $id: string; time: string | null; taken: boolean } & Record<string, unknown>;
type Match = (r: Row) => boolean;
let rows: Row[] = [];
class Databases {
  async listDocuments(_db: string, _col: string, queries: Match[]) {
    return { documents: rows.filter((r) => queries.every((q) => q(r))) };
  }
  async createDocument(_db: string, _col: string, $id: string, data: object) {
    rows.push({ time: null, taken: false, ...data, $id });
  }
  async updateDocument(_db: string, _col: string, $id: string, data: object) {
    Object.assign(rows.find((r) => r.$id === $id)!, data);
  }
}
const sdk = {
  Databases,
  Account: class {},
  Client: class { setEndpoint() {} setProject() {} setPlatform() {} },
  Functions: class {},
  Storage: class {},
  ID: { unique: () => `new${rows.length}` },
  Permission: { read() {}, write() {}, update() {}, delete() {} },
  Role: { user() {} },
  Query: {
    equal: (k: string, v: unknown): Match => (r) => r[k] === v,
    isNull: (k: string): Match => (r) => r[k] === null,
    limit: (): Match => () => true,
  },
};
Object.assign(globalThis, { fakeSdk: sdk });
register("data:text/javascript," + encodeURIComponent(`
export const resolve = (spec, ctx, next) =>
  spec === "react-native-appwrite" ? { url: "fake-sdk:", shortCircuit: true } : next(spec, ctx);
export const load = (url, ctx, next) =>
  url === "fake-sdk:"
    ? { format: "module", source: "export const { ${Object.keys(sdk)} } = globalThis.fakeSdk;", shortCircuit: true }
    : next(url, ctx);`));
for (const k of ["ENDPOINT", "PROJECT_ID", "PLATFORM", "DB_ID", "ADHERENCE_COLLECTION_ID"]) process.env[`EXPO_PUBLIC_APPWRITE_${k}`] = "test";
const { adherenceApi } = await import("../lib/appwrite.ts");

await test("the same holds for records in an account, whatever order they come back in", async () => {
  const own = { userId: "u", medId: "a", date: "2026-12-30" };
  const times = [null, "07:00", "08:00", "20:00"];
  const recorded = () => done({ a: rows.filter((r) => r.taken).map((r) => r.time ?? "*") });
  for (let bits = 0; bits < 1 << times.length; bits++) {
    const some = times.filter((_, i) => bits & (1 << i));
    for (const order of [some, [...some].reverse()]) {
      for (const i of [0, 1]) {
        rows = order.map((time, r) => ({ $id: `r${r}`, ...own, time, taken: true }));
        const before = recorded();
        const day = pastDoses(twice, before);
        for (const w of writesFor(day[i], day, before)) await adherenceApi.setTaken({ ...own, ...w });
        assert.deepEqual(checked(twice, recorded()), day.map((x, j) => (j === i ? !x.taken : x.taken)), `${order} toggling ${i}`);
      }
    }
  }
});

console.log(`${n} passed`);
