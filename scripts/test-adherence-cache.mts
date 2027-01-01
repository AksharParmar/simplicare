// Tests for the in-memory dose history (lib/store/adherence-cache.ts) against a
// fake server that pages like Appwrite. Run: npm test
import assert from "node:assert/strict";
import { createAdherenceCache, type DoseRow } from "../lib/store/adherence-cache.ts";

let n = 0;
const test = async (name: string, fn: () => Promise<void>) => {
  await fn();
  n++;
  console.log("ok -", name);
};

const HOUR = 3_600_000;
const START = Date.parse("2027-01-01T12:00:00.000Z");
const TODAY = "2027-01-01";

// A promise opened by hand, to hold a request exactly where a test needs it.
const gate = () => {
  let open!: () => void;
  const opened = new Promise<void>((r) => (open = r));
  return { opened, open };
};

function setup(pageSize = 100, maxRows = 5000) {
  const rows = new Map<string, DoseRow>();
  const server = { refusesChanges: false };
  const requests: { kind: "window" | "changed"; from: string; pages: number; rows: number }[] = [];
  // `phone` is the phone's clock; `server` stamps records.
  const clock = { phone: START, server: START };
  // Called before the server reads a page, and after it, while the answer travels.
  const hooks: { before?: (page: number) => unknown; after?: (page: number) => unknown } = {};
  let sequence = 0;

  const save = (id: string, fields: Partial<DoseRow>, stamp = (clock.server += 1000)) => {
    const at = new Date(stamp).toISOString().replace("Z", "+00:00");
    const old = rows.get(id);
    rows.set(id, {
      $id: id,
      $sequence: old?.$sequence ?? String(++sequence),
      $createdAt: old?.$createdAt ?? at,
      medId: "m1",
      date: TODAY,
      time: "08:00",
      taken: true,
      ...old,
      ...fields,
      $updatedAt: at,
    });
  };

  // Like `listAll`: one page after another, each read from the records as they
  // are at that moment, newest created first.
  const list = async (kind: "window" | "changed", from: string, matches: (d: DoseRow) => boolean) => {
    const request = { kind, from, pages: 0, rows: 0 };
    requests.push(request);
    const { before, after } = hooks;
    const out: DoseRow[] = [];
    for (let page = 1; ; page++) {
      await before?.(page);
      const last = out[out.length - 1];
      const found = [...rows.values()]
        .filter((d) => matches(d) && (!last || Number(d.$sequence) < Number(last.$sequence)))
        .sort((a, b) => Number(b.$sequence) - Number(a.$sequence))
        .slice(0, pageSize)
        .map((d) => ({ ...d }));
      await after?.(page);
      out.push(...found);
      request.pages++;
      request.rows += found.length;
      if (found.length < pageSize || out.length >= maxRows) return out;
    }
  };

  const open = () =>
    createAdherenceCache({
      now: () => clock.phone,
      fetchWindow: (from, to) => list("window", from, (d) => d.date >= from && d.date <= to),
      maxRows,
      fetchChanged: async (since) => {
        if (server.refusesChanges) throw Object.assign(new Error("Invalid query"), { code: 400 });
        return list("changed", since, (d) => Date.parse(d.$updatedAt) >= Date.parse(since));
      },
    });
  const cache = open();
  const today = () => cache.listForWindow(TODAY, TODAY);
  const taken = async () => Object.fromEntries((await today()).map((d) => [d.$id, d.taken]));
  return { cache, open, rows, server, requests, clock, hooks, save, today, taken };
}

await test("a dose unticked on another phone shows as not taken on the next read", async () => {
  const s = setup();
  s.save("a", { taken: true });
  assert.deepEqual(await s.taken(), { a: true });
  s.save("a", { taken: false });
  assert.deepEqual(await s.taken(), { a: false });
  assert.deepEqual(s.requests.map((r) => r.kind), ["window", "changed"]);
});

await test("a dose ticked on another phone shows as taken, new record or old", async () => {
  const s = setup();
  s.save("a", { taken: false });
  assert.deepEqual(await s.taken(), { a: false });
  s.clock.server += HOUR;
  s.save("a", { taken: true });
  s.save("b", { time: "13:00" });
  assert.deepEqual(await s.taken(), { a: true, b: true });
});

await test("a read with nothing changed asks for changes only", async () => {
  const s = setup();
  for (let i = 0; i < 50; i++) {
    s.save(`d${i}`, { time: `t${i}` });
    s.clock.server += HOUR;
  }
  assert.equal((await s.today()).length, 50);
  assert.equal((await s.today()).length, 50);
  assert.deepEqual(s.requests.map((r) => [r.kind, r.rows]), [["window", 50], ["changed", 1]]);
});

await test("reads at the same moment share one request", async () => {
  const s = setup();
  s.save("a", {});
  await Promise.all([s.today(), s.today(), s.today()]);
  assert.equal(s.requests.length, 1);
  await Promise.all([s.today(), s.cache.listForWindow("2026-12-01", "2026-12-31")]);
  assert.equal(s.requests.length, 2);
  // Once it has finished, there's nothing left to share.
  await s.today();
  assert.equal(s.requests.length, 3);
});

await test("a read doesn't share a request that is over 2 seconds old, or wait for it", async () => {
  const s = setup();
  s.save("a", { taken: false });
  await s.today();
  const slow = gate();
  s.hooks.after = () => slow.opened;
  const first = s.taken();
  await Promise.resolve();
  s.hooks.after = undefined;
  s.save("a", { taken: true });
  s.clock.phone += 2_000;
  assert.deepEqual(await s.taken(), { a: true });
  slow.open();
  await first;
});

await test("a read after a save never shares a request from before it", async () => {
  // Held at three points: the save starts, ends, or does both while it runs.
  for (const during of ["start", "end", "both"]) {
    const s = setup();
    s.save("a", { taken: false });
    await s.today();
    const answer = gate();
    const stored = gate();
    const saving = () => s.cache.write(async () => (await stored.opened, s.save("a", { taken: true })));
    let write = during === "end" ? saving() : null;
    s.hooks.after = () => answer.opened;
    const before = s.today();
    await Promise.resolve();
    s.hooks.after = undefined;
    write ??= saving();
    if (during !== "start") {
      stored.open();
      await write;
      assert.deepEqual(await s.taken(), { a: true }, during);
    } else {
      await s.today();
      assert.equal(s.requests.length, 3);
      stored.open();
      await write;
    }
    answer.open();
    await before;
    // The older answer arrived last and changed nothing.
    assert.deepEqual(await s.taken(), { a: true }, during);
  }
});

await test("a failed save changes nothing, and one that was stored anyway shows up", async () => {
  const s = setup();
  s.save("a", { taken: false });
  await s.today();
  await assert.rejects(s.cache.write(async () => Promise.reject(new Error("offline"))), /offline/);
  assert.deepEqual(await s.taken(), { a: false });
  // The answer got lost, but the server has it.
  await assert.rejects(
    s.cache.write(async () => {
      s.save("a", { taken: true });
      throw new Error("timeout");
    }),
    /timeout/
  );
  assert.deepEqual(await s.taken(), { a: true });
});

await test("answers arriving out of order don't bring back an older value", async () => {
  const s = setup();
  s.save("a", { taken: true });
  await s.today();
  const slow = gate();
  s.save("a", { taken: true, takenAtISO: "first" });
  s.hooks.after = () => slow.opened;
  const first = s.today();
  await Promise.resolve();
  await s.cache.write(async () => s.save("a", { taken: false }));
  s.hooks.after = undefined;
  assert.deepEqual(await s.taken(), { a: false });
  slow.open();
  assert.equal((await first)[0].taken, false);
  assert.deepEqual(await s.taken(), { a: false });
});

await test("a later answer wins even if the server that saved it has a slow clock", async () => {
  const s = setup();
  s.save("a", { taken: false });
  await s.today();
  s.save("a", { taken: true });
  assert.deepEqual(await s.taken(), { a: true });
  s.save("a", { taken: false }, s.clock.server - 50);
  assert.deepEqual(await s.taken(), { a: false });
});

await test("if the server refuses to list changes, each read downloads only its own days", async () => {
  const s = setup();
  s.save("old", { date: "2026-12-01", taken: true });
  s.save("a", { taken: false });
  await s.today();
  s.server.refusesChanges = true;
  s.save("a", { taken: true });
  // The second read joins the first, and neither may use what was in memory.
  assert.deepEqual(await Promise.all([s.taken(), s.taken()]), [{ a: true }, { a: true }]);
  s.save("a", { taken: false });
  s.requests.length = 0;
  assert.deepEqual(await s.taken(), { a: false });
  assert.deepEqual(s.requests, [{ kind: "window", from: TODAY, pages: 1, rows: 1 }]);
  s.save("b", { time: "13:00" });
  assert.deepEqual((await s.today()).map((d) => d.$id), ["a", "b"]);
});

await test("any other error fails the read, and the cache stays on", async () => {
  const s = setup();
  s.save("a", { taken: false });
  await s.today();
  s.hooks.before = () => Promise.reject(Object.assign(new Error("Unauthorized"), { code: 401 }));
  await assert.rejects(s.today());
  s.hooks.before = undefined;
  s.requests.length = 0;
  await s.today();
  assert.deepEqual(s.requests.map((r) => r.kind), ["changed"]);
});

await test("with too many records to download, none of them go missing", async () => {
  const day = (i: number) => new Date(START - i * 24 * HOUR).toISOString().slice(0, 10);
  const fill = (s: ReturnType<typeof setup>) => {
    for (let i = 199; i >= 0; i--) s.save(`d${i}`, { date: day(i) });
  };
  const month = async (s: ReturnType<typeof setup>) => (await s.cache.listForWindow(day(199), day(170))).length;

  // The first download is cut off.
  const first = setup(10, 150);
  fill(first);
  assert.equal((await first.cache.listForWindow(day(199), TODAY)).length, 150);
  assert.equal(await month(first), 30);

  // The older days are cut off.
  const older = setup(10, 100);
  fill(older);
  await older.today();
  assert.equal((await older.cache.listForWindow(day(199), TODAY)).length, 100);
  assert.equal(await month(older), 30);

  // The changes are cut off.
  const changes = setup(10, 100);
  for (let i = 199; i >= 100; i--) changes.save(`d${i}`, { date: day(i) });
  changes.save("a", {});
  await changes.today();
  changes.clock.server += HOUR;
  for (let i = 99; i >= 0; i--) changes.save(`d${i}`, { date: day(i % 50), time: `t${i}` });
  assert.equal((await changes.cache.listForWindow(day(49), day(0))).length, 100);
  assert.equal((await changes.cache.listForWindow(day(0), day(0))).length, 3);
});

await test("more than one page of changes", async () => {
  const s = setup(3);
  s.save("a", {});
  await s.today();
  for (let i = 0; i < 10; i++) s.save(`b${i}`, { time: `t${i}` });
  s.save("a", { taken: false });
  const all = await s.taken();
  assert.equal(Object.keys(all).length, 11);
  assert.equal(all.a, false);
  assert.ok(s.requests[1].pages > 1);
});

await test("a record changed while later pages load isn't skipped", async () => {
  for (const kind of ["window", "changed"] as const) {
    const s = setup(3);
    if (kind === "changed") {
      s.save("first", { time: "t" });
      await s.today();
    }
    for (let i = 0; i < 6; i++) {
      s.save(`d${i}`, { time: `t${i}`, taken: false });
      s.clock.server += HOUR;
    }
    // After page 1 (d5, d4, d3): one of its records changes, and much later so
    // does one that is still to come.
    s.hooks.before = (page) => {
      if (page !== 2) return;
      s.save("d4", { taken: true });
      s.clock.server += HOUR;
      s.save("d0", { taken: true });
    };
    await s.today();
    s.hooks.before = undefined;
    const all = await s.taken();
    assert.deepEqual([all.d4, all.d0], [true, true], kind);
  }
});

await test("a change that appears late, stamped before one already seen, isn't skipped", async () => {
  const s = setup();
  s.save("a", { taken: false });
  s.clock.server += HOUR;
  s.save("b", { time: "13:00" });
  await s.today();
  s.save("a", { taken: true }, s.clock.server - 5_000);
  assert.equal((await s.taken()).a, true);
});

await test("a read that fails throws, and leaves everything as it was", async () => {
  const s = setup(2);
  s.save("a", { taken: false });
  await s.today();
  for (let i = 0; i < 4; i++) s.save(`b${i}`, { time: `t${i}` });
  s.save("a", { taken: true });
  s.hooks.before = (page) => {
    if (page === 2) throw new Error("network");
  };
  await assert.rejects(s.today(), /network/);
  // Nothing to fall back on, even for dates it has.
  await assert.rejects(s.today(), /network/);
  await assert.rejects(s.cache.listForWindow("2026-01-01", TODAY), /network/);
  s.hooks.before = undefined;
  // The next one asks from the same point, so nothing was lost.
  const all = await s.taken();
  assert.equal(s.requests[s.requests.length - 1].from, s.requests[1].from);
  assert.deepEqual(all, { a: true, b0: true, b1: true, b2: true, b3: true });

  const fresh = setup();
  fresh.save("a", {});
  fresh.hooks.before = () => {
    throw new Error("network");
  };
  await assert.rejects(fresh.today(), /network/);
  fresh.hooks.before = undefined;
  assert.deepEqual(await fresh.taken(), { a: true });
});

await test("an empty history", async () => {
  const s = setup();
  assert.deepEqual(await s.today(), []);
  assert.deepEqual(await s.today(), []);
  s.save("a", {});
  assert.deepEqual(await s.taken(), { a: true });
  assert.deepEqual(s.requests.map((r) => r.kind), ["window", "window", "window"]);
});

await test("older dates are fetched when first asked for, together with the changes", async () => {
  const s = setup();
  s.save("old", { date: "2026-03-01", taken: false });
  s.save("edge", { date: "2026-10-02", taken: false });
  s.save("new", { taken: false });
  await s.today();
  const year = () => s.cache.listForWindow("2026-01-02", TODAY);
  s.save("new", { taken: true });
  s.save("old", { taken: true });
  assert.deepEqual((await year()).map((d) => [d.$id, d.taken]), [["old", true], ["edge", false], ["new", true]]);
  assert.deepEqual(s.requests.map((r) => r.kind), ["window", "changed", "window"]);
  // Now that it has them, they follow like the rest.
  s.save("old", { taken: false });
  assert.equal((await year())[0].taken, false);
  assert.deepEqual(s.requests.slice(3).map((r) => r.kind), ["changed"]);
  // Changing an old record doesn't pass for having all of its dates.
  const t = setup();
  t.save("old1", { date: "2026-03-01" });
  t.save("old2", { date: "2026-03-02" });
  t.save("new", {});
  await t.today();
  t.clock.server += HOUR;
  t.save("old1", { taken: false });
  await t.today();
  assert.deepEqual((await t.cache.listForWindow("2026-03-01", "2026-03-31")).map((d) => d.$id), ["old1", "old2"]);
});

await test("dates after today are included", async () => {
  const s = setup();
  s.save("a", {});
  s.save("tomorrow", { date: "2027-01-02" });
  await s.today();
  const all = await s.cache.listForWindow(TODAY, "2027-01-31");
  assert.deepEqual(all.map((d) => d.$id), ["a", "tomorrow"]);
  assert.deepEqual(await s.taken(), { a: true });
});

await test("two records of one dose stay two records", async () => {
  const s = setup();
  s.save("a1", { taken: true });
  s.save("a2", { taken: true });
  await s.today();
  s.save("a2", { taken: false });
  assert.deepEqual(await s.taken(), { a1: true, a2: false });
});

await test("records without a time keep it that way", async () => {
  const s = setup();
  s.save("none", { time: undefined });
  s.save("null", { time: null as unknown as undefined });
  await s.today();
  s.save("none", { taken: false });
  assert.deepEqual((await s.today()).map((d) => d.time), [undefined, null]);
});

await test("in the server's order, as copies, and only the fields the app uses", async () => {
  const s = setup();
  for (let i = 1; i <= 12; i++) s.save(`d${i}`, { time: `t${i}`, ...({ $permissions: ["x"] } as object) });
  const order = () => s.today().then((all) => all.map((d) => d.$id));
  const wanted = Array.from({ length: 12 }, (_, i) => `d${i + 1}`);
  assert.deepEqual(await order(), wanted);
  s.save("d2", { taken: false });
  assert.deepEqual(await order(), wanted);
  // Without `$sequence`, by creation time.
  for (const d of s.rows.values()) delete (d as Partial<DoseRow>).$sequence;
  const again = s.open();
  assert.deepEqual((await again.listForWindow(TODAY, TODAY)).map((d) => d.$id), wanted);
  assert.ok(!("$permissions" in (await s.today())[0]));
});

await test("after a medication is deleted its records are gone, even from a read already running", async () => {
  const s = setup();
  s.save("a", { medId: "m1" });
  s.save("b", { medId: "m2" });
  const slow = gate();
  s.hooks.after = () => slow.opened;
  const before = s.today();
  await Promise.resolve();
  s.hooks.after = undefined;
  s.rows.delete("a");
  s.cache.reset();
  assert.deepEqual(await s.taken(), { b: true });
  slow.open();
  await before;
  assert.deepEqual(await s.taken(), { b: true });
});

await test("records deleted on another phone go within 12 hours", async () => {
  const s = setup();
  s.save("a", {});
  s.clock.server += HOUR;
  s.save("b", {});
  await s.today();
  s.rows.delete("a");
  s.clock.phone += 12 * HOUR - 1;
  assert.deepEqual(await s.taken(), { a: true, b: true });
  s.clock.phone += 1;
  assert.deepEqual(await s.taken(), { b: true });
  // A clock set back can't keep it alive longer.
  s.save("c", {});
  await s.today();
  s.rows.delete("b");
  s.clock.phone -= 24 * HOUR;
  assert.deepEqual(await s.taken(), { c: true });
  // All of them, or a session that can't see them anymore: gone right away.
  s.rows.clear();
  assert.deepEqual(await s.today(), []);
});

await test("another account's store starts empty", async () => {
  const a = setup();
  a.save("a", {});
  await a.today();
  const b = setup();
  assert.deepEqual(await b.today(), []);
  const again = a.open();
  await again.listForWindow(TODAY, TODAY);
  assert.equal(a.requests[a.requests.length - 1].kind, "window");
});

console.log(`\n${n} adherence cache tests passed`);
