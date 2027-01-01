// Which files the app can still get to from its tabs, by following imports
// and the routes it navigates to. A screen that nothing links to any more, or
// a helper nobody imports, is a feature the user has lost.
import path from "node:path";

const ROOTS = [/^app\/_layout\.tsx$/, /^app\/index\.tsx$/, /_layout\.tsx$/, /^app\/\(app\)\/\(tabs\)\//];

export function reachableFiles(repo) {
  const files = new Map(repo.files(["app", "src", "lib"], /\.tsx?$/));
  const resolve = (from, spec) => {
    const p = path.normalize(path.join(path.dirname(from), spec));
    return [p, `${p}.ts`, `${p}.tsx`, `${p}/index.ts`, `${p}/index.tsx`].filter((f) => files.has(f));
  };
  const routes = [...files.keys()].filter((f) => f.startsWith("app/")).map((f) => [f, f.replace(/^app/, "").replace(/(\/index)?\.tsx?$/, "")]);
  // "/(app)/stats" and "/stats" are the same route: group names don't count.
  const plain = (r) => r.replace(/\/\([^/)]*\)/g, "");
  const route = (target) => {
    const r = target.split("?")[0];
    // `/medication/${id}` arrives cut off at the `$`, as "/medication/".
    const exact = routes.filter(([, p]) => p === r || (r.endsWith("/") && p.startsWith(`${r}[`)));
    return (exact.length ? exact : routes.filter(([, p]) => plain(p) === plain(r))).map(([f]) => f);
  };
  const seen = new Set();
  const queue = [...files.keys()].filter((f) => ROOTS.some((re) => re.test(f)));
  while (queue.length) {
    const f = queue.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    const text = files.get(f);
    for (const [, spec] of text.matchAll(/(?:from|import|import\(|require\()\s*["'](\.[^"']+)["']/g)) queue.push(...resolve(f, spec));
    for (const [, r] of text.matchAll(/["'`](\/[^"'`$\s]+?)["'`$]/g)) queue.push(...route(r));
  }
  return [...seen].map((f) => [f, files.get(f)]);
}
