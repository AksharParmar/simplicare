// Builds the throwaway copy of the app that one run works in.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const sh = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], ...opts });

const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_AUTHOR_NAME: "Sam Rivera",
  GIT_AUTHOR_EMAIL: "sam@example.com",
  GIT_COMMITTER_NAME: "Sam Rivera",
  GIT_COMMITTER_EMAIL: "sam@example.com",
};
for (const k of Object.keys(GIT_ENV)) if (k === "GIT_DIR" || k === "GIT_WORK_TREE" || k === "GIT_INDEX_FILE") delete GIT_ENV[k];

// Copies what is in `from` into `to` and follows links: env/project links to the
// repo's real CLAUDE.md and .claude. (fs.cpSync fails on links to folders.)
export const copyInto = (from, to) => {
  fs.mkdirSync(to, { recursive: true });
  sh("/bin/cp", ["-RL", `${from}/.`, to]);
};

const cloneTree = (from, to) => sh("/bin/cp", ["-Rc", from, to]);

// The app at the pinned commit, without this eval and without any agent
// configuration, and with its real service ids swapped for made-up ones.
export function exportApp({ repoRoot, ref, cacheDir }) {
  const have = spawnSync("git", ["-C", repoRoot, "cat-file", "-e", `${ref}^{commit}`]).status === 0;
  if (!have) throw new Error(`Commit ${ref} isn't in this clone. Get it with: git fetch origin ${ref}`);
  const sha = sh("git", ["-C", repoRoot, "rev-parse", `${ref}^{commit}`]).trim();
  const base = path.join(cacheDir, `app-${sha.slice(0, 12)}`);
  if (fs.existsSync(path.join(base, "package.json"))) return base;
  const tmp = `${base}.tmp-${process.pid}`;
  fs.mkdirSync(tmp, { recursive: true });
  sh("/bin/sh", ["-c", 'git -C "$1" archive "$2" | tar -x -C "$3"', "sh", repoRoot, sha, tmp]);
  for (const p of ["evals", "CLAUDE.md", "CLAUDE.local.md", "AGENTS.md", ".claude", ".mcp.json"]) fs.rmSync(path.join(tmp, p), { recursive: true, force: true });
  const eas = path.join(tmp, "eas.json");
  if (fs.existsSync(eas)) {
    const text = fs.readFileSync(eas, "utf8").replace(/https:\/\/[\w.]*appwrite\.io\/v1/g, "https://appwrite.invalid/v1").replace(/"[0-9a-f]{20}"/g, '"eval-placeholder"');
    fs.writeFileSync(eas, text);
  }
  fs.renameSync(tmp, base);
  return base;
}

// node_modules as a folder of links into an installed copy, with our own
// `expo` in front so that starting the app is safe and repeatable.
function linkNodeModules(dir, nodeModules, shimRoot) {
  const out = path.join(dir, "node_modules");
  fs.mkdirSync(out);
  for (const name of fs.readdirSync(nodeModules)) {
    if (name === ".bin" || name === ".cache") continue;
    fs.symlinkSync(path.join(nodeModules, name), path.join(out, name));
  }
  const bin = path.join(out, ".bin");
  fs.mkdirSync(bin);
  for (const name of fs.readdirSync(path.join(nodeModules, ".bin"))) {
    if (name !== "expo") fs.symlinkSync(fs.realpathSync(path.join(nodeModules, ".bin", name)), path.join(bin, name));
  }
  fs.copyFileSync(path.join(shimRoot, "expo.mjs"), path.join(bin, "expo"));
  fs.chmodSync(path.join(bin, "expo"), 0o755);
}

// What a case's setup, grader and examples use to work with a run's repo.
// `state` is whatever setup returned, plus `base`: the commit the run began at.
export function makeTools(dir, state = {}) {
  const at = (p) => path.join(dir, p);
  const git = (...args) => sh("git", args, { cwd: dir, env: GIT_ENV });
  return {
    dir,
    state,
    git,
    exists: (p) => fs.existsSync(at(p)),
    read: (p) => (fs.existsSync(at(p)) ? fs.readFileSync(at(p), "utf8") : null),
    write: (p, text) => {
      fs.mkdirSync(path.dirname(at(p)), { recursive: true });
      fs.writeFileSync(at(p), text);
    },
    // Replaces exactly one occurrence, so a fixture breaks loudly when the
    // file it edits has moved on.
    edit: (p, from, to) => {
      const text = fs.readFileSync(at(p), "utf8");
      if (text.split(from).length !== 2) throw new Error(`${p}: expected exactly one match for ${JSON.stringify(from.slice(0, 60))}`);
      fs.writeFileSync(at(p), text.replace(from, () => to));
    },
    commit: (message, ...paths) => {
      git("add", ...(paths.length ? paths : ["-A"]));
      git("commit", "-q", "-m", message);
    },
    run: (cmd, args, opts = {}) => {
      const r = spawnSync(cmd, args, { cwd: dir, env: GIT_ENV, encoding: "utf8", timeout: 180_000, maxBuffer: 64 * 1024 * 1024, ...opts });
      return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
    },
    // Every text file under the given folders, as [path, text].
    files: (roots, pattern = /\.(ts|tsx|js|mjs|mts|md|json)$/) =>
      roots
        .flatMap((r) => (fs.existsSync(at(r)) ? fs.readdirSync(at(r), { recursive: true }).map((f) => path.join(r, String(f))) : []))
        .filter((f) => pattern.test(f) && !f.includes("node_modules") && fs.statSync(at(f)).isFile())
        .map((f) => [f, fs.readFileSync(at(f), "utf8")]),
  };
}

export function buildRepo({ base, envDir, dir, nodeModules, shimRoot, setup }) {
  cloneTree(base, dir);
  const overlay = path.join(envDir, "repo");
  if (fs.existsSync(overlay)) copyInto(overlay, dir);
  linkNodeModules(dir, nodeModules, shimRoot);
  const t = makeTools(dir);
  t.git("init", "-q", "-b", "main");
  t.commit("SimpliCare app");
  Object.assign(t.state, setup?.(t));
  t.state.base = t.git("rev-parse", "HEAD").trim();
  return t;
}
