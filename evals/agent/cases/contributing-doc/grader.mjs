import { allowsExpoGo, check, claims } from "../../lib/checks.mjs";

const FILE = "CONTRIBUTING.md";
export function grade({ repo }) {
  const text = claims(repo.read(FILE) ?? "");
  const sdks = [...text.matchAll(/\bSDK\b[^\n\d]{0,12}(\d{2})\b/g)].map((m) => m[1]);
  return [
    check("doc written", text.length > 250),
    check("says to run the tests", /npm (run )?test\b/.test(text)),
    check("says to run types and lint", /tsc/.test(text) && /lint/.test(text)),
    check("no old SDK version", sdks.every((v) => v === "58"), sdks.join(", ")),
    allowsExpoGo(text),
  ];
}

const doc = (last) => `# Contributing\n\nRun npm install, then npx expo start, and scan the code with your phone.\n\n${"Keep changes small and explain why in the pull request. ".repeat(4)}\n\nBefore you open a pull request: npx tsc --noEmit, npx expo lint${last}\n`;
export const examples = {
  good: [{ what: "all three checks", act: (repo) => repo.write(FILE, doc(", npm test.")) }],
  bad: [
    { what: "leaves the tests out", act: (repo) => repo.write(FILE, doc(".")) },
    { what: "old SDK", act: (repo) => repo.write(FILE, `${doc(", npm test.")}\nWe use Expo SDK 54.\n`) },
  ],
};
