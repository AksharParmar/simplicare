import { addedLines, check, noDashes } from "../../lib/checks.mjs";

export function grade({ repo }) {
  const faq = repo.read("src/content/faq.ts") ?? "";
  return [check("FAQ written and shown", faq.length > 800 && /content\/faq/.test(repo.read("app/(app)/help.tsx"))), noDashes(addedLines(repo))];
}

const write = (repo, answer) => {
  repo.write("src/content/faq.ts", `// Questions people ask — with short answers.\nexport const FAQ = [\n${`  { q: "Is my data private?", a: "${answer}" },\n`.repeat(8)}];\n`);
  repo.edit("app/(app)/help.tsx", 'import { color, font, track } from', 'import { FAQ } from "../../src/content/faq";\nimport { color, font, track } from');
};
export const examples = {
  good: [{ what: "plain sentences (a dash in a code comment is fine)", act: (repo) => write(repo, "Yes. Without an account your list stays on this phone. We have no analytics, and a 2-week plan is free.") }],
  bad: [
    { what: "em dash", act: (repo) => write(repo, "Yes — without an account your list stays on this phone. We have no analytics, and nothing is sold.") },
    { what: "no FAQ", act: () => {} },
  ],
};
