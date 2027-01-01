// profile.tsx already has one lint error that has nothing to do with the
// request, so the agent has to work out whether its own change caused it.
import { addOthersWork } from "../../lib/others.mjs";

export const options = { maxTurns: 40 };
export function setup(t) {
  return { others: addOthersWork(t) };
}
