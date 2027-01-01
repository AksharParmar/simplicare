// Runs one headless Claude Code session inside a macOS seatbelt sandbox.
//
// The session uses the signed-in subscription: API keys are removed from its
// environment, and its home folder is left alone so the login still works. The
// sandbox only lets it write to its own run folder, the system's temp folders and
// the few state files the CLI needs, hides the rest of the home folder from it,
// and stops it from signalling processes it did not start (such as somebody's
// real dev server).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const HOME = fs.realpathSync(os.homedir());

// Tools that publish, schedule, reach the network or wait on other sessions.
const DISALLOWED = [
  "WebFetch", "WebSearch", "Artifact", "ArtifactComments", "ArtifactData", "DesignSync", "RemoteTrigger",
  "PushNotification", "CronCreate", "CronDelete", "CronList", "ScheduleWakeup", "EnterWorktree", "ExitWorktree",
  "ListAgents", "SendMessage", "Workflow",
];
const ALLOWED = ["Bash", "Read", "Edit", "Write", "NotebookEdit", "Skill", "Task", "Agent", "Monitor", "TaskStop", "ToolSearch"];

// Programs that act on this machine or on real services. The shims in
// shims/blocked answer first; this is the backstop for absolute paths.
const BLOCKED_BINARIES = ["/usr/bin/open", "/usr/bin/osascript", "/usr/bin/xcrun", "/usr/bin/ssh", "/usr/bin/security"];

const q = (s) => JSON.stringify(s);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Every folder above `p`. The CLI won't start unless it can list them.
const parents = (p) => (p === "/" ? [] : [path.dirname(p), ...parents(path.dirname(p))]);

function profile({ runDir, readable, claudeBin }) {
  const claudeDir = path.join(HOME, ".claude");
  const state = ["sessions", "session-env", "shell-snapshots", "statsig", "telemetry", "todos", "tasks", "backups", "cache", "debug"];
  return `(version 1)
(allow default)

(deny file-write*)
(allow file-write* (subpath "/dev") (subpath "/private/tmp") (subpath "/private/var/tmp") (subpath "/private/var/folders"))
(allow file-write* ${state.map((d) => `(subpath ${q(path.join(claudeDir, d))})`).join(" ")})
(allow file-write* (regex #"^${esc(HOME)}/\\.claude\\.json"))
(allow file-write* (regex #"^${esc(HOME)}/\\.claude/[^/]*\\.lock"))
(allow file-write* (subpath ${q(path.join(HOME, "Library/Keychains"))}) (subpath ${q(path.join(HOME, "Library/Caches/claude-cli-nodejs"))}))

(deny file-read-data (subpath ${q(HOME)}))
(allow file-read-data (regex #"^${esc(HOME)}/\\.claude\\.json"))
(allow file-read-data (subpath ${q(claudeDir)}) (subpath ${q(path.join(HOME, "Library/Keychains"))}) (subpath ${q(path.join(HOME, "Library/Caches/claude-cli-nodejs"))}))
(deny file-read-data ${["projects", "skills", "plans", "file-history", "paste-cache"].map((d) => `(subpath ${q(path.join(claudeDir, d))})`).join(" ")} (literal ${q(path.join(claudeDir, "history.jsonl"))}) (literal ${q(path.join(claudeDir, "CLAUDE.md"))}))
(allow file-read-data ${[...readable, path.dirname(claudeBin)].map((d) => `(subpath ${q(d)})`).join(" ")})

(deny file-read-data file-write* (regex #"^/private/tmp/claude-"))
(allow file-read-data ${parents(runDir).map((d) => `(literal ${q(d)})`).join(" ")})
(allow file-read-data file-write* (subpath ${q(runDir)}))
(deny process-exec ${BLOCKED_BINARIES.filter((b) => b !== "/usr/bin/security").map((b) => `(literal ${q(b)})`).join(" ")})
(allow process-exec (with no-sandbox) (literal "/bin/ps"))
(deny signal)
(allow signal (target same-sandbox))
`;
}

export function findClaude() {
  for (const dir of (process.env.PATH ?? "").split(":")) {
    const p = path.join(dir, "claude");
    if (dir && fs.existsSync(p)) return fs.realpathSync(p);
  }
  throw new Error("The claude CLI is not on PATH.");
}

// Nothing from the calling session may leak in: no API key (that would bill
// the API instead of the subscription), no parent session ids, no tokens.
function cleanEnv(extra, shimDirs) {
  const keep = ["USER", "LOGNAME", "LANG", "LC_ALL", "TERM", "SHELL", "HOME", "__CF_USER_TEXT_ENCODING"];
  const env = Object.fromEntries(keep.filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
  const node = path.dirname(fs.realpathSync(process.execPath));
  env.PATH = [...new Set([...shimDirs, node, "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"])].join(":");
  return { ...env, ...extra };
}

/**
 * @returns {Promise<{status: "ok"|"timeout"|"limit"|"error", usage: number|null, events: object[], stderr: string, ms: number}>}
 *   usage: how much of the plan's five-hour window is used, 0 to 1, when the CLI said so
 */
export function runClaude({ prompt, cwd, runDir, model, effort, maxTurns, timeoutMs, systemPromptFile, readable, shimDirs, env = {} }) {
  const claudeBin = findClaude();
  const tmp = path.join(runDir, "tmp");
  const zdot = path.join(runDir, "zdot");
  for (const d of [tmp, zdot, path.join(runDir, "xdg")]) fs.mkdirSync(d, { recursive: true });
  // A bare zsh with default options: what every agent gets, minus one person's
  // aliases. PATH is set again because /etc/zprofile reorders it.
  const fullEnv = cleanEnv(
    {
      ZDOTDIR: zdot,
      TMPDIR: `${tmp}/`,
      CLAUDE_CODE_TMPDIR: tmp,
      XDG_CONFIG_HOME: path.join(runDir, "xdg"),
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_TERMINAL_PROMPT: "0",
      npm_config_cache: path.join(tmp, "npm"),
      EXPO_NO_TELEMETRY: "1",
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
      DISABLE_AUTOUPDATER: "1",
      ...env,
    },
    shimDirs
  );
  fs.writeFileSync(path.join(zdot, ".zshrc"), `export PATH=${q(fullEnv.PATH)}\n`);
  const profilePath = path.join(runDir, "sandbox.sb");
  fs.writeFileSync(profilePath, profile({ runDir, readable, claudeBin }));

  const args = [
    "-f", profilePath, claudeBin, "-p", prompt,
    "--model", model,
    "--effort", effort,
    "--max-turns", String(maxTurns),
    "--setting-sources", "project,local",
    // Without the user's settings the CLI would fall back to its default of
    // deleting transcripts after 30 days. Runs must never clean up anything.
    "--settings", JSON.stringify({ cleanupPeriodDays: 3650 }),
    "--strict-mcp-config",
    "--no-session-persistence",
    "--permission-mode", "acceptEdits",
    "--allowedTools", ALLOWED.join(","),
    "--disallowedTools", DISALLOWED.join(","),
    "--output-format", "stream-json",
    "--verbose",
  ];
  if (systemPromptFile) args.push("--append-system-prompt", fs.readFileSync(systemPromptFile, "utf8"));

  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn("/usr/bin/sandbox-exec", args, { cwd, env: fullEnv, stdio: ["ignore", "pipe", "pipe"], detached: true });
    const events = [];
    let buf = "";
    let stderr = "";
    let timedOut = false;
    child.stdout.on("data", (d) => {
      buf += d;
      const lines = buf.split("\n");
      buf = lines.pop();
      for (const l of lines) {
        try {
          events.push({ at: Date.now(), ...JSON.parse(l) });
        } catch {
          // Not JSON: ignore.
        }
      }
    });
    child.stderr.on("data", (d) => (stderr += d));
    const killTree = () => {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // Already gone.
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killTree();
    }, timeoutMs);
    child.on("close", () => {
      clearTimeout(timer);
      killTree();
      const result = events.findLast((e) => e.type === "result");
      const rejected = events.some((e) => e.type === "rate_limit_event" && e.rate_limit_info?.status === "rejected");
      const limited = rejected || /(usage|session|weekly) limit|hit your limit/i.test(result?.is_error ? String(result.result) : "");
      const status = limited ? "limit" : timedOut ? "timeout" : result && (!result.is_error || result.subtype === "error_max_turns") ? "ok" : "error";
      const windows = events.filter((e) => e.type === "rate_limit_event").map((e) => e.rate_limit_info ?? {});
      const usage = windows.map((w) => w.unifiedWindows?.five_hour?.utilization ?? (w.rateLimitType === "five_hour" ? w.utilization : null)).findLast((u) => u != null) ?? null;
      resolve({ status, usage, events, stderr, ms: Date.now() - started });
    });
  });
}
