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
  now?: () => number;
};

type Base = {
  // Every record dated `from` or later is in `rows`. Older ones may be too.
  from: string;
  rows: Map<string, DoseRow>;
  // Every change the server made up to this time is in `rows`. It's the
  // `$updatedAt` of the first record of a download: later pages can hold newer
  // times, but also miss changes to records on pages already read.
  cursor: string;
  startedAt: number;
};

type Refresh = { from: string; startedAt: number; writes: number; rows: Promise<Map<string, DoseRow>> };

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

// The newer version of a record wins, so a slow answer can't undo a later one.
function merge(rows: Map<string, DoseRow>, incoming: DoseRow[]) {
  for (const doc of incoming) {
    const kept = rows.get(doc.$id);
    if (kept && ms(kept.$updatedAt) > ms(doc.$updatedAt)) continue;
    rows.set(doc.$id, Object.fromEntries(KEPT_FIELDS.map((k) => [k, doc[k]])) as DoseRow);
  }
}

export function createAdherenceCache({ fetchWindow, fetchChanged, now = Date.now }: Fetchers) {
  let base: Base | null = null;
  let running: Refresh | null = null;
  // Goes up when a save starts and when it ends.
  let writes = 0;
  let resets = 0;

  // False if the phone's clock was set back, too.
  const isWithin = (limit: number, startedAt: number) => {
    const age = now() - startedAt;
    return age >= 0 && age < limit;
  };

  async function downloadAll(from: string) {
    const startedAt = now();
    const round = resets;
    const docs = await fetchWindow(from, LAST_DAY);
    const rows = new Map<string, DoseRow>();
    merge(rows, docs);
    // With no records there's no server time to continue from, so the next read
    // downloads everything again (which is nothing).
    const cursor = docs[0]?.$updatedAt;
    if (round === resets) base = cursor ? { from, rows, cursor, startedAt } : null;
    return rows;
  }

  async function downloadChanges(kept: Base, from: string) {
    const [changed, older] = await Promise.all([
      fetchChanged(new Date(ms(kept.cursor) - OVERLAP_MS).toISOString()),
      from < kept.from ? fetchWindow(from, dayjs(kept.from).subtract(1, "day").format("YYYY-MM-DD")) : [],
    ]);
    // The record the cursor came from is always in the overlap. If not even that
    // comes back, records were deleted or this session can't see them anymore.
    if (!changed.length) return downloadAll(from);
    merge(kept.rows, older);
    merge(kept.rows, changed);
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

  return {
    async listForWindow(from: string, to: string): Promise<DoseRow[]> {
      // Screens that load together share one request, but never one that may have
      // been answered before a save on this phone.
      const shared =
        running && running.from <= from && running.writes === writes && isWithin(JOIN_MS, running.startedAt)
          ? running
          : refresh(from);
      const rows = await shared.rows;
      return [...rows.values()].filter((d) => d.date >= from && d.date <= to).sort(inServerOrder);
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
