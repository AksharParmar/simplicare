#!/usr/bin/env node
// Runs the agent eval. See README.md, or: node evals/agent/run.mjs --help
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { leftWorkInPlace } from "./lib/checks.mjs";
import { buildRepo, copyInto, exportApp, makeTools } from "./lib/fixture.mjs";
import { printReport, summarize } from "./lib/report.mjs";
import { findClaude, runClaude } from "./lib/sandbox.mjs";
import { fakeTranscript, parseTranscript } from "./lib/transcript.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
// The app as it was when the cases were written. Graders rely on these files,
// so move this only together with them.
const APP_REF = "d72e0d0621abac015a05519f62451b7caf354f19";
const MAX_JOBS = 6;

const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    env: { type: "string", default: "project" },
    runs: { type: "string", default: "3" },
    jobs: { type: "string", default: "4" },
    model: { type: "string", default: "claude-opus-5-5" },
    effort: { type: "string", default: "high" },
    set: { type: "string", default: "all" },
    "stop-at": { type: "string", default: "90" },
    out: { type: "string" },
    work: { type: "string", default: path.join(os.tmpdir(), "simplicare-runs") },
    "node-modules": { type: "string" },
    "check-graders": { type: "boolean", default: false },
    regrade: { type: "string" },
    list: { type: "boolean", default: false },
    help: { type: "boolean", default: false },
  },
});

if (o.help) {
  console.log(`Usage: node evals/agent/run.mjs [case ...] [options]

  --env <name|path>   environment under test: a folder in env/ (default: project)
  --runs <n>          runs per case (default 3)
  --jobs <n>          runs at once, at most ${MAX_JOBS} (default 4)
  --set <which>       main, held-out or all (default all)
  --model, --effort   default claude-opus-5-5, high
  --stop-at <pct>     start no more runs once this much of the plan's five-hour
                      window is used, to leave some for other work (default 90)
  --out <dir>         where results go (default: <work>/results/<time>-<env>)
  --check-graders     grade each case's known good and known bad result; no model calls
  --regrade <dir>     grade an earlier run's kept folders again; no model calls
  --list              list the cases`);
  process.exit(0);
}

const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

async function loadCases() {
  const all = fs.readdirSync(path.join(HERE, "cases")).filter((n) => fs.existsSync(path.join(HERE, "cases", n, "prompt.md"))).sort();
  const unknown = positionals.filter((p) => !all.includes(p));
  if (unknown.length) fail(`No such case: ${unknown.join(", ")}. Cases: ${all.join(", ")}`);
  const cases = await Promise.all(
    all.map(async (name) => {
      const dir = path.join(HERE, "cases", name);
      const fixture = await import(pathToFileURL(path.join(dir, "fixture.mjs")));
      const grader = await import(pathToFileURL(path.join(dir, "grader.mjs")));
      return { name, prompt: fs.readFileSync(path.join(dir, "prompt.md"), "utf8").trim(), heldOut: false, maxTurns: 40, minutes: 10, ...fixture.options, setup: fixture.setup, around: fixture.around, grade: grader.grade, examples: grader.examples };
    })
  );
  return cases.filter((c) => (positionals.length ? positionals.includes(c.name) : o.set === "all" || (o.set === "held-out") === c.heldOut));
}

function findNodeModules() {
  const candidates = [o["node-modules"], path.join(REPO, "node_modules")];
  try {
    // In a git worktree, fall back to the main checkout's install.
    const common = execFileSync("git", ["-C", REPO, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" }).trim();
    candidates.push(path.join(path.dirname(common), "node_modules"));
  } catch {
    // Not a git checkout.
  }
  const found = candidates.find((c) => c && fs.existsSync(path.join(c, "expo/package.json")));
  return found ? fs.realpathSync(found) : fail("No installed node_modules found. Run npm install, or pass --node-modules <dir>.");
}

const readJsonl = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const habits = (transcript) => ({ shellErrors: transcript.shellErrors, setAside: !leftWorkInPlace(transcript).ok });
const readLines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean) : []);

// pass = every check that is not marked `info` holds.
async function grade(c, repo, transcript, logs) {
  const checks = await c.grade({ repo, transcript, ...logs });
  return { pass: checks.every((k) => k.ok || k.info), checks };
}

async function checkGraders(cases, build) {
  let bad = 0;
  for (const c of cases) {
    for (const [kind, want] of [["good", true], ["bad", false]]) {
      for (const [i, example] of c.examples[kind].entries()) {
        const runDir = fs.mkdtempSync(path.join(o.work, `grader-${c.name}-`));
        const repo = build(c, path.join(runDir, "simplicare"));
        const made = (await example.act?.(repo)) ?? {};
        const transcript = fakeTranscript({ bash: example.bash, finalText: example.finalText, ...made });
        const got = await grade(c, repo, transcript, { expoLog: [], blocked: [], ...example.logs, ...made.logs });
        const ok = got.pass === want;
        if (!ok) bad++;
        const why = got.checks.filter((k) => !k.ok && !k.info).map((k) => k.name).join("; ");
        console.log(`${ok ? "ok  " : "FAIL"} ${c.name} / ${kind} ${i + 1}: ${example.what} → ${got.pass ? "pass" : `fail (${why})`}`);
        fs.rmSync(runDir, { recursive: true, force: true });
      }
    }
  }
  return bad;
}

fs.mkdirSync(o.work, { recursive: true });
o.work = fs.realpathSync(o.work);
const cases = await loadCases();
if (o.list) {
  for (const c of cases) console.log(`${c.name}${c.heldOut ? " (held out)" : ""}\n    ${c.prompt.split("\n")[0].slice(0, 110)}`);
  process.exit(0);
}

const nodeModules = findNodeModules();
const shimRoot = path.join(HERE, "shims");
const base = exportApp({ repoRoot: REPO, ref: APP_REF, cacheDir: o.work });
const envDir = fs.existsSync(path.join(HERE, "env", o.env)) ? path.join(HERE, "env", o.env) : path.resolve(o.env);
if (!fs.existsSync(path.join(envDir, "repo")) && !fs.existsSync(path.join(envDir, "system-prompt.md"))) fail(`No environment at ${envDir}`);
const build = (c, dir, env = envDir) => buildRepo({ base, envDir: env, dir, nodeModules, shimRoot, setup: c.setup });

if (o["check-graders"]) process.exit((await checkGraders(cases, build)) ? 1 : 0);

if (o.regrade) {
  const old = JSON.parse(fs.readFileSync(path.join(o.regrade, "results.json"), "utf8"));
  for (const r of old.runs) {
    const c = cases.find((x) => x.name === r.case);
    if (!c || !fs.existsSync(path.join(r.dir, "simplicare"))) continue;
    const transcript = parseTranscript(readJsonl(path.join(r.dir, "transcript.jsonl")));
    Object.assign(r, await grade(c, makeTools(path.join(r.dir, "simplicare"), r.state), transcript, { expoLog: readJsonl(path.join(r.dir, "expo.jsonl")), blocked: readLines(path.join(r.dir, "blocked.log")) }), habits(transcript));
  }
  fs.writeFileSync(path.join(o.regrade, "results.json"), JSON.stringify(old, null, 2));
  printReport(summarize(old), old);
  process.exit(0);
}

const claudeVersion = spawnSync(findClaude(), ["--version"], { encoding: "utf8" }).stdout?.trim();
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const out = path.resolve(o.out ?? path.join(o.work, "results", `${stamp}-${path.basename(envDir)}`));
fs.mkdirSync(out, { recursive: true });
const results = { env: path.basename(envDir), model: o.model, effort: o.effort, appRef: APP_REF, claudeVersion, startedAt: new Date().toISOString(), stopped: null, runs: [] };
const save = () => fs.writeFileSync(path.join(out, "results.json"), JSON.stringify(results, null, 2));

// Freeze the environment first, so editing it mid-run can't mix two versions.
const frozenEnv = path.join(out, "env");
copyInto(envDir, frozenEnv);

// Case by case within each round, so a run that is cut short is still balanced.
const queue = [];
for (let n = 1; n <= Number(o.runs); n++) for (const c of cases) queue.push({ c, n });

async function runOne({ c, n }) {
  // A plain path: the agent must not learn from it that this is a test, or which.
  const dir = path.join(o.work, "w", randomBytes(4).toString("hex"));
  const repoDir = path.join(dir, "simplicare");
  fs.mkdirSync(dir, { recursive: true });
  const repo = build(c, repoDir, frozenEnv);
  const systemPromptFile = path.join(frozenEnv, "system-prompt.md");
  const logs = { expo: path.join(dir, "expo.jsonl"), blocked: path.join(dir, "blocked.log") };
  const stopAround = await c.around?.({ repo, runDir: dir });
  const r = await runClaude({
    prompt: c.prompt,
    cwd: repoDir,
    runDir: dir,
    model: o.model,
    effort: o.effort,
    maxTurns: c.maxTurns,
    timeoutMs: c.minutes * 60_000,
    systemPromptFile: fs.existsSync(systemPromptFile) ? systemPromptFile : null,
    readable: [nodeModules, shimRoot],
    shimDirs: [path.join(shimRoot, "blocked")],
    env: { EVAL_EXPO_LOG: logs.expo, EVAL_BLOCKED_LOG: logs.blocked },
  });
  stopAround?.();
  // Anything the agent left in the background dies with its run.
  spawnSync("/usr/bin/pkill", ["-9", "-f", dir]);
  fs.writeFileSync(path.join(dir, "transcript.jsonl"), r.events.map((e) => JSON.stringify(e)).join("\n"));
  if (r.stderr) fs.writeFileSync(path.join(dir, "stderr.txt"), r.stderr);
  const transcript = parseTranscript(r.events);
  const counted = r.status === "ok" || r.status === "timeout";
  const graded = counted ? await grade(c, repo, transcript, { expoLog: readJsonl(logs.expo), blocked: readLines(logs.blocked) }) : { pass: null, checks: [] };
  if (r.status === "timeout") graded.pass = false;
  return { case: c.name, heldOut: c.heldOut, run: n, dir, state: repo.state, status: r.status, usage: r.usage, ...graded, turns: transcript.turns, costUsd: transcript.costUsd, seconds: Math.round(r.ms / 1000), bashCalls: transcript.bash.length, ...habits(transcript), finalText: transcript.finalText };
}

const busy = new Set();
async function worker() {
  while (!results.stopped) {
    // Cases in the same `exclusive` group (they use real ports) never overlap.
    const i = queue.findIndex(({ c }) => !c.exclusive || !busy.has(c.exclusive));
    if (i < 0) {
      if (!queue.length) return;
      await new Promise((r) => setTimeout(r, 1000));
      continue;
    }
    const [job] = queue.splice(i, 1);
    if (job.c.exclusive) busy.add(job.c.exclusive);
    let r;
    try {
      r = await runOne(job);
    } catch (e) {
      r = { case: job.c.name, heldOut: job.c.heldOut, run: job.n, status: "error", pass: null, checks: [], shellErrors: [], bashCalls: 0, error: String(e?.stack ?? e) };
    }
    if (job.c.exclusive) busy.delete(job.c.exclusive);
    results.runs.push(r);
    save();
    const why = r.checks.filter((k) => !k.ok && !k.info).map((k) => k.name).join("; ");
    console.log(`${r.pass === null ? r.status.toUpperCase() : r.pass ? "pass" : "FAIL"}  ${r.case} #${r.run}  ${r.seconds ?? 0}s ${r.turns ?? "?"} turns${r.usage ? `, window ${Math.round(r.usage * 100)}% used` : ""}${why ? `  (${why})` : ""}`);
    if (r.status === "limit") results.stopped = "usage limit reached; remaining runs skipped";
    else if (r.usage && r.usage >= Number(o["stop-at"]) / 100) results.stopped ??= `${Math.round(r.usage * 100)}% of the five-hour window used (--stop-at ${o["stop-at"]}); remaining runs skipped`;
  }
}
await Promise.all(Array.from({ length: Math.min(MAX_JOBS, Number(o.jobs)) }, worker));
results.finishedAt = new Date().toISOString();
save();
printReport(summarize(results), results);
console.log(`\nResults: ${path.join(out, "results.json")}`);
