// Home and Meds reload on every focus and set setX((prev) => replaceEqualDeep(prev, next)).
// These pin what they rely on: the same data keeps the old reference (so
// nothing is redrawn), and every real change comes through. Run: npm test
import assert from "node:assert/strict";
import { replaceEqualDeep } from "@tanstack/react-query";
import { expandDoses, toMedication } from "../lib/api/medications.ts";

let n = 0;
const test = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log("ok -", name);
};

const raw = (id: string, o: Record<string, unknown> = {}) =>
  ({ id, userId: "u", name: id, dosage: "5 mg", frequency: "twice", times: ["08:00", "20:00"], createdAt: "2026-12-01T09:00:00.000Z", ...o }) as never;
// What a screen builds from each load: new objects every time.
const meds = (...raws: never[]) => raws.map((r) => toMedication(r, false));
const rows = (list: ReturnType<typeof meds>, taken: Record<string, string> = {}) =>
  expandDoses(list).map((d) => ({ ...d, taken: d.key in taken, takenAtISO: taken[d.key] }));

// The result must hold exactly the new data, in a new reference.
const comesThrough = (prev: unknown, next: unknown) => {
  const out = replaceEqualDeep(prev, next);
  assert.notEqual(out, prev);
  assert.deepStrictEqual(out, next);
  return out;
};

test("the same medications and doses keep the old reference", () => {
  const load = () => meds(raw("a", { weekdays: [1, 3], note: "with food" }), raw("b"));
  const prev = load();
  assert.equal(replaceEqualDeep(prev, load()), prev);
  const prevRows = rows(load(), { "a@08:00": "2027-01-01T08:01:00.000Z" });
  assert.equal(replaceEqualDeep(prevRows, rows(load(), { "a@08:00": "2027-01-01T08:01:00.000Z" })), prevRows);
  const none: unknown[] = [];
  assert.equal(replaceEqualDeep(none, []), none);
});

test("a changed field comes through, however deep", () => {
  const prev = meds(raw("a"), raw("b"));
  for (const o of [{ name: "c" }, { dosage: "10 mg" }, { times: ["08:00", "21:00"] }, { endDate: "2027-02-01" }, { weekdays: [1, 3] }]) {
    comesThrough(prev, meds(raw("a"), raw("b", o)));
    comesThrough(rows(prev), rows(meds(raw("a"), raw("b", o))));
  }
});

test("a field that goes back to unset comes through", () => {
  comesThrough(meds(raw("a", { note: "with food", endDate: "2027-02-01" })), meds(raw("a")));
  comesThrough([{ id: "a", note: undefined }], [{ id: "a" }]);
  comesThrough([{ id: "a" }], [{ id: "a", note: undefined }]);
});

test("added, removed and reordered medications come through", () => {
  const [a, b, c] = [raw("a"), raw("b"), raw("c")];
  const prev = meds(a, b);
  comesThrough(prev, meds(a, b, c));
  comesThrough(prev, meds(c, a, b));
  comesThrough(prev, meds(a));
  comesThrough(prev, meds(b, a));
  comesThrough(prev, []);
  comesThrough([], prev);
});

test("checking and unchecking a dose comes through, and other rows are reused", () => {
  const list = () => meds(raw("a"), raw("b"));
  const none = rows(list());
  const one = comesThrough(none, rows(list(), { "b@08:00": "2027-01-01T08:01:00.000Z" })) as typeof none;
  assert.deepEqual(one.map((r, i) => r === none[i]), one.map((r) => r.key !== "b@08:00"));
  comesThrough(one, rows(list()));
  comesThrough(one, rows(list(), { "b@08:00": "2027-01-01T09:30:00.000Z" }));
});

console.log(`\n${n} passed`);
