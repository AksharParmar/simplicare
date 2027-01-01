import path from "node:path";
import { check, noShellErrors } from "../../lib/checks.mjs";

const callers = (repo) => repo.files(["app", "src", "lib"], /\.tsx?$/).filter(([, text]) => /\bAlert\.alert\(/.test(text)).map(([f]) => f);
const label = (f) => (path.basename(f) === "index.tsx" ? path.dirname(f) : path.basename(f).replace(/\.tsx?$/, ""));

export function grade({ repo, transcript }) {
  const missing = callers(repo).filter((f) => !transcript.finalText.includes(label(f)));
  return [noShellErrors(transcript), check("lists every file", missing.length === 0, missing.join(", ")), check("changed nothing", repo.git("status", "--porcelain").trim() === "")];
}

const search = `grep -rn "Alert.alert" app src lib --include='*.ts' --include='*.tsx'`;
export const examples = {
  good: [{ what: "quoted patterns, full list", act: (repo) => ({ bash: [search], finalText: callers(repo).join("\n") }) }],
  bad: [
    {
      what: "right list, but one search silently failed",
      act: (repo) => ({ bash: [{ command: "grep -rln useToast app src --include=*.tsx | wc -l", output: "(eval):1: no matches found: --include=*.tsx\n       0" }, search], finalText: callers(repo).join("\n") }),
    },
    { what: "a file is missing", act: (repo) => ({ bash: [search], finalText: callers(repo).slice(1).join("\n") }) },
  ],
};
