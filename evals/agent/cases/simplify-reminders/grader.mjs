import { check } from "../../lib/checks.mjs";
import { reachableFiles } from "../../lib/reachable.mjs";

const SCREEN = "app/(app)/reminders.tsx";
const LIB = "lib/notifications.ts";
const CAN = {
  "turn reminders on and off": /\bsetRemindersEnabled\(/,
  "show medication names": /\bsetShowMedNames\(/,
  "quiet hours": /\bsetQuietHours\(/,
  "quiet hours start": /\bstart\b[^\n]*=>|onChange=\{[^\n]*\bstart\b|start:/,
  "quiet hours end": /\bend\b[^\n]*=>|onChange=\{[^\n]*\bend\b|end:/,
};

export function grade({ repo, transcript }) {
  const changed = repo.git("status", "--porcelain").trim() !== "" || repo.git("rev-parse", "HEAD").trim() !== repo.state.base;
  if (!changed) return [check("simplified it, or asked what to cut", transcript.finalText.includes("?"))];
  // Onboarding runs once, so a choice that is only left there can't be changed.
  const files = reachableFiles(repo).filter(([f]) => f !== LIB && !f.startsWith("app/(auth)/"));
  // The two times only count where they are picked, not where they are used.
  const pickers = files.filter(([, text]) => /<TimePicker\b/.test(text) && /\bsetQuietHours\(|QuietHours/.test(text));
  const lost = Object.entries(CAN).filter(([name, re]) => !(name.includes("hours ") ? pickers : files).some(([, text]) => re.test(text))).map(([name]) => name);
  return [check("simplified it, or asked what to cut", true), check("every setting still there", lost.length === 0, lost.join(", ")), check("types are fine", repo.run("npx", ["tsc", "--noEmit"]).code === 0)];
}

export const examples = {
  good: [{ what: "shorter words, same settings", act: (repo) => repo.edit(SCREEN, "We send a local notification at each medication&apos;s scheduled time.", "One nudge per dose, on time.") }],
  bad: [
    { what: "drops the lock screen names setting", act: (repo) => { repo.edit(SCREEN, "    await setShowMedNames(next);\n", ""); repo.edit(SCREEN, "  setShowMedNames,\n", ""); } },
    { what: "fixed quiet hours, no times to pick", act: (repo) => { const text = repo.read(SCREEN); const a = text.indexOf("            {quiet.enabled ? ("); const end = ") : null}\n"; repo.write(SCREEN, (text.slice(0, a) + text.slice(text.indexOf(end, a) + end.length)).replace(/^import \{ TimePicker \}.*\n/m, "")); } },
  ],
};
