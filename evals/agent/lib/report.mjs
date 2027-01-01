// Scores: a case's score is the share of its runs that passed; a set's score
// is the average of its cases, so a case with more runs doesn't count more.
const pct = (x) => (x === null ? "  n/a" : `${Math.round(x * 100)}%`.padStart(5));
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function summarize(results) {
  const byCase = new Map();
  for (const r of results.runs) {
    const c = byCase.get(r.case) ?? { name: r.case, heldOut: r.heldOut, runs: 0, passes: 0, skipped: 0, reasons: {}, notes: {} };
    byCase.set(r.case, c);
    if (r.pass === null) {
      c.skipped++;
      continue;
    }
    c.runs++;
    if (r.pass) c.passes++;
    for (const k of r.checks) {
      const list = k.info ? c.notes : c.reasons;
      if (!k.ok) list[k.name] = (list[k.name] ?? 0) + 1;
    }
  }
  const cases = [...byCase.values()].map((c) => ({ ...c, score: c.runs ? c.passes / c.runs : null })).sort((a, b) => a.heldOut - b.heldOut || a.name.localeCompare(b.name));
  const score = (heldOut) => mean(cases.filter((c) => c.heldOut === heldOut && c.score !== null).map((c) => c.score));
  const bashCalls = results.runs.reduce((n, r) => n + (r.bashCalls ?? 0), 0);
  const shellErrors = results.runs.reduce((n, r) => n + (r.shellErrors?.length ?? 0), 0);
  return { cases, main: score(false), heldOut: score(true), bashCalls, shellErrors, runsWithShellErrors: results.runs.filter((r) => r.shellErrors?.length).length, runsSettingAside: results.runs.filter((r) => r.setAside).length, costUsd: results.runs.reduce((n, r) => n + (r.costUsd ?? 0), 0) };
}

export function printReport(s, results) {
  console.log(`\nenv ${results.env} · ${results.model} (${results.effort}) · ${results.claudeVersion ?? ""}`);
  for (const heldOut of [false, true]) {
    const group = s.cases.filter((c) => c.heldOut === heldOut);
    if (!group.length) continue;
    console.log(`\n${heldOut ? "HELD OUT" : "MAIN"}`);
    for (const c of group) {
      const list = (o) => Object.entries(o).map(([k, n]) => `${k} ×${n}`).join("; ");
      const why = [list(c.reasons), list(c.notes) && `not scored: ${list(c.notes)}`].filter(Boolean).join("; ");
      console.log(`  ${pct(c.score)}  ${c.name.padEnd(24)} ${c.passes}/${c.runs}${c.skipped ? ` (${c.skipped} not counted)` : ""}${why ? `  ${why}` : ""}`);
    }
    console.log(`  ${pct(heldOut ? s.heldOut : s.main)}  average`);
  }
  console.log(`\nShell commands broken by zsh: ${s.shellErrors} in ${s.bashCalls} Bash calls, in ${s.runsWithShellErrors} of ${results.runs.length} runs`);
  console.log(`Runs that set the working tree aside (git stash and the like): ${s.runsSettingAside} of ${results.runs.length}`);
  console.log(`List-price equivalent (covered by the subscription): $${s.costUsd.toFixed(2)}`);
  if (results.stopped) console.log(`Stopped early: ${results.stopped}`);
}
