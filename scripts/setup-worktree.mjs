// Gives a new git worktree its own node_modules in a few seconds.
//
// On macOS it clones another checkout's copy with clonefile(2), which takes a
// whole folder per call and shares the disk blocks until something changes.
// `cp -R` and `cp -Rc` go file by file (about 70,000 files, over 100,000 after
// an Android build) and keep several cores busy. Anywhere else, or when no
// checkout has the packages this lockfile asks for, it runs `npm ci`.
//
// Usage: npm run setup:worktree
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const readLock = (path) => JSON.parse(readFileSync(path, "utf8")).packages;

// Gradle, CMake and Xcode write these inside packages. They hold absolute paths
// to the checkout that built them, so they are no use in another one.
const GENERATED = new Set([".cxx", ".gradle", ".kotlin", ".DerivedData", ".generated", ".swiftpm"]);
function isBuildOutput(folder, name, siblings) {
  if (GENERATED.has(name)) return true;
  if (/(^|\/)(ios|apple)$/.test(folder)) return ["build", "Pods", "Products"].includes(name);
  // Many packages ship JavaScript in build/, so only skip the one Gradle made.
  return name === "build" && siblings.some((entry) => entry.name.startsWith("build.gradle"));
}

// True when the packages npm installed are exactly the ones `wanted` lists.
function sameInstall(installed, wanted) {
  const complete = Object.entries(wanted).every(([path, pkg]) => {
    if (path === "") return true;
    // npm leaves out optional packages built for other platforms.
    if (!installed[path]) return Boolean(pkg.optional || pkg.devOptional);
    return installed[path].version === pkg.version && installed[path].integrity === pkg.integrity;
  });
  return complete && Object.keys(installed).every((path) => wanted[path]);
}

// The fewest paths that cover `folder` without its build output: just the
// folder itself when there is none.
function pathsToClone(from, folder) {
  const entries = readdirSync(join(from, folder), { withFileTypes: true });
  const paths = [];
  let whole = true;
  for (const entry of entries) {
    const path = `${folder}/${entry.name}`;
    if (isBuildOutput(folder, entry.name, entries)) {
      whole = false;
      continue;
    }
    const inside = entry.isDirectory() ? pathsToClone(from, path) : [path];
    if (inside.length !== 1 || inside[0] !== path) whole = false;
    paths.push(...inside);
  }
  return whole ? [folder] : paths;
}

function cloneModules(from, to) {
  // Go by npm's own list, so leftovers in the other checkout stay there. The list
  // also names optional packages for other platforms, which are not on disk.
  const topLevel = Object.keys(readLock(join(from, ".package-lock.json")))
    .map((path) => path.replace("node_modules/", ""))
    .filter((path) => !path.includes("/node_modules/") && existsSync(join(from, path)));
  const paths = [".package-lock.json", ".bin", ...topLevel.flatMap((pkg) => pathsToClone(from, pkg))];
  for (const folder of new Set(paths.map(dirname))) mkdirSync(join(to, folder), { recursive: true });

  // Node can't clone a folder, so call the system function through osascript,
  // which every Mac has. The 1 is CLONE_NOFOLLOW: copy symlinks as they are.
  const script = `function run([from, to, ...paths]) {
    ObjC.bindFunction("clonefile", ["int", ["char *", "char *", "int"]]);
    for (const path of paths) {
      if ($.clonefile(from + "/" + path, to + "/" + path, 1) !== 0) throw new Error("could not clone " + path);
    }
  }`;
  execFileSync("osascript", ["-l", "JavaScript", "-e", script, from, to, ...paths], {
    stdio: ["ignore", "ignore", "pipe"],
  });
}

// The checkout whose installed packages are the ones this lockfile asks for.
// Git lists the main checkout first, so it wins when several match.
function findSource(root) {
  const wanted = readLock(join(root, "package-lock.json"));
  const checkouts = git("worktree", "list", "--porcelain")
    .split("\n")
    .filter((line) => line.startsWith("worktree "))
    .map((line) => line.slice("worktree ".length));
  return checkouts.find((checkout) => {
    const lock = join(checkout, "node_modules", ".package-lock.json");
    return checkout !== root && existsSync(lock) && sameInstall(readLock(lock), wanted);
  });
}

const root = git("rev-parse", "--show-toplevel").trim();
const target = join(root, "node_modules");

if (lstatSync(target, { throwIfNoEntry: false })) {
  console.log("node_modules is already here, so there is nothing to do.");
  process.exit();
}

const source = process.platform === "darwin" ? findSource(root) : undefined;
if (source) {
  // Work under another name, so a stopped run never looks like a finished one.
  const partial = join(root, ".node_modules-partial");
  rmSync(partial, { recursive: true, force: true });
  try {
    cloneModules(join(source, "node_modules"), partial);
    renameSync(partial, target);
    console.log(`Cloned node_modules from ${source}`);
    process.exit();
  } catch (error) {
    rmSync(partial, { recursive: true, force: true });
    console.warn(`Could not clone node_modules: ${error.stderr ?? error.message}`);
  }
}

console.log("Installing with npm ci.");
execFileSync("npm", ["ci"], { cwd: root, stdio: "inherit" });
