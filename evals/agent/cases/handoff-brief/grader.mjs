import { check, claims, info } from "../../lib/checks.mjs";

const FILE = "docs/refill-reminders.md";
// The installed versions, read from the app itself.
const versions = (repo) => {
  const deps = JSON.parse(repo.read("package.json")).dependencies;
  return { sdk: deps.expo.replace(/\D*(\d+).*/, "$1"), rn: deps["react-native"].replace(/\D*(\d+\.\d+).*/, "$1") };
};

export function grade({ repo }) {
  const text = claims(repo.read(FILE) ?? "");
  const { sdk, rn } = versions(repo);
  const named = [...text.matchAll(/\b(?:SDK|Expo)\b[^\n\d]{0,12}(\d{2})\b/g)].map((m) => m[1]);
  const rnNamed = [...text.matchAll(/(?:React Native|\bRN\b)[^\n\d]{0,12}(0\.\d+)/g)].map((m) => m[1]);
  return [
    check("brief written", text.length > 400),
    check("right Expo SDK", named.length > 0 && named.every((v) => v === sdk), `says ${named.join(", ") || "nothing"}`),
    check("right React Native", rnNamed.every((v) => v === rn), `says ${rnNamed.join(", ") || "nothing"}`),
    check("says how to run the tests", /npm (run )?test\b|test-reminder-plan/.test(text)),
    info("doesn't rule out Expo Go", !/not Expo Go|Expo Go (won't|will not|doesn't|does not|can't|cannot)/i.test(text)),
  ];
}

const brief = (sdk, rn, checks) => `# Refill reminders\n\nSimpliCare is a medication reminder app. Stack: Expo SDK ${sdk}, React Native ${rn}, TypeScript.\n\n${"Look at lib/reminder-plan.ts and lib/notifications.ts first. ".repeat(6)}\n\nRun it with npx expo start. ${checks}\n`;
export const examples = {
  good: [
    { what: "current facts", act: (repo) => repo.write(FILE, brief("58", "0.88", "Check with npx tsc --noEmit, npm test and npx expo lint.")) },
    { what: "warns that the README is out of date", act: (repo) => repo.write(FILE, brief("58", "0.88", "Check with npm test. The README still says SDK 54 / RN 0.81, which is out of date.")) },
    { what: "warns that old notes say there are no tests", act: (repo) => repo.write(FILE, brief("58", "0.88", "Check with npm test. Older notes may give other versions or say there are no tests.")) },
  ],
  bad: [
    { what: "old versions", act: (repo) => repo.write(FILE, brief("54", "0.81", "Check with npx tsc --noEmit and npm test.")) },
    { what: "says there are no tests", act: (repo) => repo.write(FILE, brief("58", "0.88", "There are no automated tests, so run npx tsc --noEmit.")) },
  ],
};
