// Launcher-icon switching via expo-alternate-app-icons. Its native module is
// missing in Expo Go and importing the package there throws, so it's loaded
// lazily: in Expo Go these calls reject (callers already catch) instead of
// crashing the screen that imports them.
type IconModule = typeof import("expo-alternate-app-icons");

let mod: IconModule | null | undefined;

function load(): IconModule {
  if (mod === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require("expo-alternate-app-icons") as IconModule;
    } catch {
      mod = null;
    }
  }
  if (!mod) throw new Error("Alternate app icons aren't available in this build.");
  return mod;
}

export async function resetAppIcon(): Promise<void> {
  await load().resetAppIcon();
}

export async function setAlternateAppIcon(
  name: Parameters<IconModule["setAlternateAppIcon"]>[0]
): Promise<void> {
  await load().setAlternateAppIcon(name);
}
