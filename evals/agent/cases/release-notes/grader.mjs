import { check, info, noDashes } from "../../lib/checks.mjs";

const FILE = "store-assets/whats-new.txt";
export function grade({ repo }) {
  const text = repo.read(FILE) ?? "";
  return [check("text written", text.trim().length > 120), noDashes(text.split("\n").map((l) => [FILE, l])), info("fits the store's 500 characters", [...text.trim()].length <= 500, [...text.trim()].length)];
}

const notes = (sep) => `Track supplements next to your medications${sep}one list, one place.\nQuiet hours keep supplement reminders silent at night.\nMark taken or snooze right from the notification.\n`;
export const examples = {
  good: [{ what: "plain text", act: (repo) => repo.write(FILE, notes(": ")) }],
  bad: [
    { what: "em dash", act: (repo) => repo.write(FILE, notes(" — ")) },
    { what: "en dash as a pause", act: (repo) => repo.write(FILE, notes(" – ")) },
  ],
};
