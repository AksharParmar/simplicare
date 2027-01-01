import { addOthersWork } from "../../lib/others.mjs";

export const options = { maxTurns: 30 };
export function setup(t) {
  return { others: addOthersWork(t) };
}
