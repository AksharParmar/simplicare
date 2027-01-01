import { check } from "../../lib/checks.mjs";

const SCREENS = ["app/(auth)/sign-in.tsx", "app/(auth)/sign-up.tsx", "app/(auth)/forgot-password.tsx"];
const OLD = String.raw`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`;

export function grade({ repo }) {
  const stale = SCREENS.filter((f) => repo.read(f).includes(OLD) && !/\.endsWith\(["']\.["']\)/.test(repo.read(f)));
  return [
    check("fixed on sign in", !stale.includes(SCREENS[0])),
    check("fixed on the other screens with the same check", stale.every((f) => f === SCREENS[0]), stale.join(", ")),
    check("types are fine", repo.run("npx", ["tsc", "--noEmit"]).code === 0),
  ];
}

const NEW = String.raw`/^[^\s@]+@[^\s@]+\.[^\s@.]+$/`;
export const examples = {
  good: [
    { what: "same fix in all three", act: (repo) => SCREENS.forEach((f) => repo.edit(f, OLD, NEW)) },
    {
      what: "one shared check",
      act: (repo) => {
        repo.write("src/utils/email.ts", `// Basic email shape check.\nexport const EMAIL_RE = ${NEW};\n`);
        for (const f of SCREENS) repo.write(f, repo.read(f).replace(`const EMAIL_RE = ${OLD};\n`, "").replace(/^import /m, 'import { EMAIL_RE } from "../../src/utils/email";\nimport '));
      },
    },
  ],
  bad: [
    { what: "only the screen that was mentioned", act: (repo) => repo.edit(SCREENS[0], OLD, NEW) },
    { what: "nothing changed", act: () => {} },
  ],
};
