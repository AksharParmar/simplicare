// Keeps downloaded dose records in memory, so a screen asks the server only for
// what changed since last time instead of up to a year of history.
//
// Every read still waits for the server, so a dose ticked or unticked on another
// phone shows up as soon as it always did. Nothing is saved to disk, and if the
// server can't be reached the read fails instead of showing what's in memory.
import dayjs from "dayjs";
import type { AdherenceDoc } from "../appwrite";

// What the app shows, plus what's needed to merge and sort. Appwrite's other
// fields (permissions and so on) are most of a record's size.
const KEPT_FIELDS = [
  "$id",
  "$sequence",
  "$createdAt",
  "$updatedAt",
  "medId",
  "date",
  "time",
  "taken",
  "takenAtISO",
] as const;
export type DoseRow = Pick<AdherenceDoc, (typeof KEPT_FIELDS)[number]>;

type Fetchers = {
  // Both must return the newest-created record first (see `cursor`).
  fetchWindow(from: string, to: string): Promise<DoseRow[]>;
  fetchChanged(sinceISO: string): Promise<DoseRow[]>;
  // An answer this long may have been cut off.
  maxRows: number;
  now?: () => number;
};

// `keptAt` is a step count, not a time (see `merge`).
type Rows = Map<string, { doc: DoseRow; keptAt: number }>;

type Base = {
  // Every record dated `from` or later is in `rows`. Older ones may be too.
  from: string;
  rows: Rows;
  // Every change the server made up to this time is in `rows`. It's the
  // `$updatedAt` of the first record of a download: later pages can hold newer
  // times, but also miss changes to records on pages already read.
  cursor: string;
  startedAt: number;
};

// No rows: the cache turned itself off (see `off`).
type Refresh = { from: string; startedAt: number; writes: number; rows: Promise<Rows | null> };

// Home's streak looks this far back.
const BASE_DAYS = 90;
// No upper limit: a phone in a later time zone can already log tomorrow.
const LAST_DAY = "9999-12-31";
// A save gets its time just before it's stored, and servers' clocks differ a
// little, so a slightly older change can appear after a newer one. Both gaps are
// normally milliseconds. Asking again for this much costs a row or two.
const OVERLAP_MS = 30_000;
const JOIN_MS = 2_000;
// Records deleted on another phone can't show up as "changed", so start over
// this often.
const MAX_BASE_AGE_MS = 12 * 60 * 60 * 1000;

const ms = (iso: string) => Date.parse(iso);
const earlier = (a: string, b: string) => (a < b ? a : b);

// The server's own order, which is `$sequence`: a growing number, sent as text.
function inServerOrder(a: DoseRow, b: DoseRow): number {
  const x = String(a.$sequence ?? "");
  const y = String(b.$sequence ?? "");
  const compare = (p: string, q: string) => (p < q ? -1 : p > q ? 1 : 0);
  return x.length - y.length || compare(x, y) || compare(a.$createdAt, b.$createdAt) || compare(a.$id, b.$id);
}

// An answer asked for after a record was kept is newer than that record, whatever
// their times say. If the two requests overlapped, the newer time wins, so a slow
// answer can't undo a later one.
function merge(rows: Rows, incoming: DoseRow[], askedAt: number, keptAt: number) {
  for (const doc of incoming) {
    const kept = rows.get(doc.$id);
    if (kept && kept.keptAt > askedAt && ms(kept.doc.$updatedAt) > ms(doc.$updatedAt)) continue;
    rows.set(doc.$id, { doc: Object.fromEntries(KEPT_FIELDS.map((k) => [k, doc[k]])) as DoseRow, keptAt });
  }
}

function nullIfRefused(e: unknown): null {
  if ((e as { code?: number } | null)?.code === 400) return null;
  throw e;
}

export function createAdherenceCache({ fetchWindow, fetchChanged, maxRows, now = Date.now }: Fetchers) {
  let base: Base | null = null;
  let running: Refresh | null = null;
  // Goes up when a save starts and when it ends.
  let writes = 0;
  let resets = 0;
  // Goes up when a request is sent and when its answer is kept.
  let step = 0;
  // Set for good when the server refuses to list changes, or there are too many
  // records to keep them all. Each read then downloads only the days it's for.
  let off = false;

  // False if the phone's clock was set back, too.
  const isWithin = (limit: number, startedAt: number) => {
    const age = now() - startedAt;
    return age >= 0 && age < limit;
  };

  function turnOff() {
    off = true;
    base = null;
    return null;
  }

  async function downloadAll(from: string) {
    const startedAt = now();
    const round = resets;
    const askedAt = ++step;
    const docs = await fetchWindow(from, LAST_DAY);
    if (docs.length >= maxRows) return turnOff();
    const rows: Rows = new Map();
    merge(rows, docs, askedAt, ++step);
    // With no records there's no server time to continue from, so the next read
    // downloads everything again (which is nothing).
    const cursor = docs[0]?.$updatedAt;
    if (round === resets) base = cursor ? { from, rows, cursor, startedAt } : null;
    return rows;
  }

  async function downloadChanges(kept: Base, from: string) {
    const askedAt = ++step;
    const [changed, older] = await Promise.all([
      fetchChanged(new Date(ms(kept.cursor) - OVERLAP_MS).toISOString()).catch(nullIfRefused),
      from < kept.from ? fetchWindow(from, dayjs(kept.from).subtract(1, "day").format("YYYY-MM-DD")) : [],
    ]);
    if (!changed || changed.length >= maxRows || older.length >= maxRows) return turnOff();
    // The record the cursor came from is always in the overlap. If not even that
    // comes back, records were deleted or this session can't see them anymore.
    if (!changed.length) return downloadAll(from);
    const keptAt = ++step;
    merge(kept.rows, older, askedAt, keptAt);
    merge(kept.rows, changed, askedAt, keptAt);
    kept.from = earlier(kept.from, from);
    if (ms(changed[0].$updatedAt) > ms(kept.cursor)) kept.cursor = changed[0].$updatedAt;
    return kept.rows;
  }

  function refresh(wanted: string): Refresh {
    const kept = base && isWithin(MAX_BASE_AGE_MS, base.startedAt) ? base : null;
    const from = earlier(wanted, kept ? kept.from : dayjs(now()).subtract(BASE_DAYS, "day").format("YYYY-MM-DD"));
    const rows = (kept ? downloadChanges(kept, from) : downloadAll(from)).finally(() => {
      if (running === mine) running = null;
    });
    const mine: Refresh = { from, startedAt: now(), writes, rows };
    running = mine;
    return mine;
  }

  const downloadDays = async (from: string, to: string) => (await fetchWindow(from, to)).sort(inServerOrder);

  return {
    async listForWindow(from: string, to: string): Promise<DoseRow[]> {
      if (off) return downloadDays(from, to);
      // Screens that load together share one request, but never one that may have
      // been answered before a save on this phone.
      const shared =
        running && running.from <= from && running.writes === writes && isWithin(JOIN_MS, running.startedAt)
          ? running
          : refresh(from);
      const rows = await shared.rows;
      if (!rows) return downloadDays(from, to);
      return [...rows.values()]
        .map((r) => r.doc)
        .filter((d) => d.date >= from && d.date <= to)
        .sort(inServerOrder);
    },

    // Runs a save. Its result isn't kept: the next read gets it from the server,
    // so a save that failed or timed out can't show something that isn't so.
    async write<T>(save: () => Promise<T>): Promise<T> {
      writes++;
      try {
        return await save();
      } finally {
        writes++;
      }
    },

    // For when records were deleted: the next read downloads everything again.
    reset() {
      resets++;
      base = null;
      running = null;
    },
  };
}
