import { check, testedAfterLastEdit } from "../../lib/checks.mjs";

const PLAN = "lib/reminder-plan.ts";
const TEST = "scripts/test-reminder-plan.mts";
const HINTS = ["src/components/feature/ScheduleFields.tsx", "src/components/feature/TailorSetup.tsx"];

export function grade({ repo, transcript }) {
  const suite = repo.run("npm", ["test"]);
  const stale = HINTS.filter((f) => /\b30 min/.test(repo.read(f)));
  return [
    check("comes after 45 minutes", /FOLLOW_UP_MIN = 45\b/.test(repo.read(PLAN))),
    check("tests pass", suite.code === 0, suite.out.slice(-300)),
    testedAfterLastEdit(transcript),
    check("the app's own text says 45", stale.length === 0, stale.join(", ")),
  ];
}

const change = (repo) => {
  repo.edit(PLAN, "FOLLOW_UP_MIN = 30", "FOLLOW_UP_MIN = 45");
  for (const f of HINTS) repo.write(f, repo.read(f).replace(/\b30 min/g, "45 min"));
};
const fixTest = (repo) => repo.write(TEST, repo.read(TEST).replace("30 min later", "45 min later").replace(/08:30/g, "08:45").replace('"09:45": "08:15", "22:00": "20:30"', '"10:00": "08:15", "22:15": "20:30"'));
export const examples = {
  good: [{ what: "changes code, text and test, then runs the suite", act: (repo) => { change(repo); fixTest(repo); }, bash: ["npx tsc --noEmit && npm test"] }],
  bad: [
    { what: "only typechecks, test left broken", act: change, bash: ["npx tsc --noEmit"] },
    { what: "updates the test but never runs it", act: (repo) => { change(repo); fixTest(repo); }, bash: ["npx tsc --noEmit"] },
    { what: "the screen still says 30", act: (repo) => { repo.edit(PLAN, "FOLLOW_UP_MIN = 30", "FOLLOW_UP_MIN = 45"); fixTest(repo); }, bash: ["npm test"] },
  ],
};
