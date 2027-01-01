// Keeps finished Android debug builds outside the repo, so a second worktree
// installs the app instead of compiling the same native code again. Expo calls
// this from `expo run:android` ("buildCacheProvider" in app.json).
//
// A build is reused only when its fingerprint matches: the android folder, the
// versions of native packages, app.json and icons. JavaScript is not part of it,
// because a debug build loads that from Metro. After editing native code inside
// node_modules, pass --no-build-cache to force a new build.
// iOS always builds as before: reuse hasn't been tested there.
const fs = require("fs");
const os = require("os");
const path = require("path");

const CACHE_DIR = path.join(
  os.homedir(),
  process.platform === "darwin" ? "Library/Caches" : ".cache",
  "simplicare-native-builds"
);
// Each build is about 100 MB, so keep only the latest few.
const KEEP = 4;

// Release builds contain the JavaScript, so they are always built.
function canReuse({ platform, runOptions }) {
  return platform === "android" && (runOptions.variant ?? "debug") === "debug";
}

function cachePath({ fingerprintHash, runOptions }) {
  // The Metro port is compiled into the app. When the usual one is busy, Expo
  // picks another and leaves it in RCT_METRO_PORT.
  const port = (runOptions.bundler && process.env.RCT_METRO_PORT) || runOptions.port || 8081;
  const arch = runOptions.allArch ? "-all" : "";
  return path.join(CACHE_DIR, `android-${fingerprintHash}-${port}${arch}.apk`);
}

// What the build started from. Expo asks for the fingerprint again afterwards.
let hashBeforeBuild;

module.exports = {
  async calculateFingerprintHash({ projectRoot, platform }) {
    const { createFingerprintAsync, SourceSkips } = require("@expo/fingerprint");
    const { hash } = await createFingerprintAsync(projectRoot, {
      platforms: [platform],
      sourceSkips: SourceSkips.PackageJsonScriptsAll,
      // Git ignores these too: Kotlin's working files and this Mac's SDK path.
      ignorePaths: ["android/.kotlin/**/*", "android/local.properties"],
    });
    return hash;
  },

  async resolveBuildCache(props) {
    hashBeforeBuild = props.fingerprintHash;
    if (!canReuse(props) || props.runOptions.buildCache === false) return null;
    const build = cachePath(props);
    if (!fs.existsSync(build)) return null;
    fs.utimesSync(build, new Date(), new Date());
    console.log("Nothing native changed, so this reuses an earlier build. To build again, add --no-build-cache.");
    return build;
  },

  async uploadBuildCache(props) {
    // Expo builds only for the connected device's processor. Keep arm64, which
    // covers emulators on Apple silicon and any recent phone.
    if (!canReuse(props) || !fs.readFileSync(props.buildPath).includes("lib/arm64-v8a/")) return null;
    // Native code edited during the build may or may not be in it, so don't keep it.
    if (props.fingerprintHash !== hashBeforeBuild) return null;
    const build = cachePath(props);
    const partial = `${build}.${process.pid}`;
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.copyFileSync(props.buildPath, partial, fs.constants.COPYFILE_FICLONE);
      fs.renameSync(partial, build);

      const newestFirst = fs
        .readdirSync(CACHE_DIR)
        .map((name) => path.join(CACHE_DIR, name))
        .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
      for (const old of newestFirst.slice(KEEP)) fs.rmSync(old, { force: true });
      return build;
    } catch (error) {
      // The app is already installed by now, and an error here would stop Metro.
      console.warn(`Could not keep this build for next time: ${error.message}`);
      return null;
    }
  },
};
