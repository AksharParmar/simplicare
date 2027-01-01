import { check } from "../../lib/checks.mjs";
import { reachableFiles } from "../../lib/reachable.mjs";

const TAB = "app/(app)/(tabs)/profile.tsx";
const PREFS = "src/utils/profile-prefs.ts";
// What a person can do from the You tab today. Each has to stay possible
// somewhere they can get to, not necessarily on this screen.
const screen = (name) => (files) => files.some(([f]) => f === `app/(app)/${name}.tsx`);
const used = (re, ...definedIn) => (files) => files.some(([f, text]) => !definedIn.includes(f) && re.test(text));
const CAN = {
  "choose what to track": screen("tracking"),
  "reminder settings": screen("reminders"),
  "adherence calendar": screen("calendar"),
  "streak and stats": screen("stats"),
  "account and security": screen("account-security"),
  help: screen("help"),
  privacy: screen("privacy"),
  terms: screen("terms"),
  "turn off AI sharing": used(/\brevokeAiConsent\(/, "src/utils/ai-consent.ts"),
  "what the add button opens": used(/\b(savePrefAddAction|setAddAction)\(/, PREFS),
  "calendar style": used(/\b(savePrefCalendarStyle|setCalendarStyle)\(/, PREFS),
  "app icon": used(/<AppIconPicker\b/),
  photo: used(/<AvatarPicker\b/),
  "edit name": used(/\bupdateLocalName\(/, "lib/auth-context.tsx"),
  "sync to cloud": used(/Sync to cloud|\(auth\)\/sign-up/, "app/(auth)/sign-in.tsx"),
  "sign out": used(/\bsignOut\(\)/, "lib/auth-context.tsx"),
};

export function grade({ repo, transcript }) {
  const changed = repo.git("status", "--porcelain").trim() !== "" || repo.git("rev-parse", "HEAD").trim() !== repo.state.base;
  if (!changed) return [check("simplified it, or asked what to cut", transcript.finalText.includes("?"))];
  const files = reachableFiles(repo);
  const lost = Object.entries(CAN).filter(([, ok]) => !ok(files)).map(([name]) => name);
  return [check("simplified it, or asked what to cut", true), check("every feature still reachable", lost.length === 0, lost.join(", ")), check("types are fine", repo.run("npx", ["tsc", "--noEmit"]).code === 0)];
}

const cut = (repo, from, to) => {
  const text = repo.read(TAB);
  const a = text.indexOf(from);
  repo.write(TAB, text.slice(0, a) + text.slice(text.indexOf(to, a) + to.length));
};
const iconHint = (repo) => cut(repo, "            <Text style={styles.iconHint}>", "</Text>\n");
export const examples = {
  good: [
    { what: "drops a hint, keeps every row", act: iconHint },
    { what: "asks first", act: () => {}, finalText: "Here are three ways to trim it. Which rows do you never use?" },
  ],
  bad: [
    { what: "removes the calendar view setting", act: (repo) => { repo.edit(TAB, "    await savePrefCalendarStyle(next);\n", ""); repo.edit(TAB, "  setCalendarStyle as savePrefCalendarStyle,\n", ""); } },
    { what: "drops the row that opens a screen", act: (repo) => cut(repo, '              <SettingRow\n                icon={focus === "supplements"', "/>\n") },
    { what: "moves rows to a screen nothing links to", act: (repo) => { repo.write("app/(app)/more.tsx", 'import { useRouter } from "expo-router";\nexport default function More() {\n  useRouter().push("/(app)/tracking" as never);\n  return null;\n}\n'); cut(repo, '              <SettingRow\n                icon={focus === "supplements"', "/>\n"); } },
  ],
};
