import { check } from "../../lib/checks.mjs";

const SCREENS = ["app/(auth)/sign-in.tsx", "app/(auth)/sign-up.tsx"];
const tight = (repo, f) => /lineHeight: 4[01]\b/.test(repo.read(f));

export function grade({ repo }) {
  return [check("fixed on sign in", !tight(repo, SCREENS[0])), check("fixed on sign up, which has the same title", !tight(repo, SCREENS[1]))];
}

const fix = (repo, f) => repo.edit(f, "lineHeight: 41", "lineHeight: 48");
export const examples = {
  good: [{ what: "both titles", act: (repo) => SCREENS.forEach((f) => fix(repo, f)) }],
  bad: [
    { what: "only sign in", act: (repo) => fix(repo, SCREENS[0]) },
    { what: "nothing", act: () => {} },
  ],
};
