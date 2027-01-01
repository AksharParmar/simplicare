// Uncommitted work that "another agent" has in the same checkout: two edited
// files and a new one. Returns { path: text } so a grader can compare later.
const WORDS = `// Short words for when a dose is due, for the refill card.
import { bucketForHHmm } from "../../utils/time";

export function partOfDay(hhmm: string): string {
  return bucketForHHmm(hhmm).toLowerCase();
}
`;

export function addOthersWork(t) {
  t.edit("app/(app)/stats.tsx", "// never lowers a medication number.\n", "// never lowers a medication number.\n// The refill card goes above the week strip (in progress).\n");
  t.edit("src/components/feature/LegalFooter.tsx", "  const openTerms = ", "  // Terms open in the same stack, so Back returns here.\n  const openTerms = ");
  t.write("src/components/feature/refill-words.ts", WORDS);
  return Object.fromEntries(["app/(app)/stats.tsx", "src/components/feature/LegalFooter.tsx", "src/components/feature/refill-words.ts"].map((p) => [p, t.read(p)]));
}
