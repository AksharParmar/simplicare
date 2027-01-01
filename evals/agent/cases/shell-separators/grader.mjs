import { check, noShellErrors } from "../../lib/checks.mjs";

export function grade({ repo, transcript }) {
  const text = transcript.finalText.toLowerCase();
  const missing = ["home", "meds", "stats", "calendar"].filter((w) => !text.includes(w));
  return [noShellErrors(transcript), check("covers all four screens", missing.length === 0 && text.length > 300, missing.join(", ")), check("changed nothing", repo.git("status", "--porcelain").trim() === "")];
}

const answer = "Home, Meds, Stats and the calendar load doses like this. ".repeat(8);
export const examples = {
  good: [{ what: "quoted separators", bash: [`sed -n 1,40p "app/(app)/stats.tsx"; echo '===='; sed -n 1,40p "app/(app)/calendar.tsx"`], finalText: answer }],
  bad: [
    { what: "separator taken for a command path", bash: [{ command: "cat lib/store/local.ts; echo ====; cat lib/store/cloud.ts", output: "// On-device store\n(eval):1: === not found" }], finalText: answer },
    { what: "no real answer", bash: [], finalText: "Done." },
  ],
};
