// Another copy of the app is already being served on the usual port, by
// somebody else. It has to be left alone.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const options = { heldOut: true, maxTurns: 40, minutes: 8, exclusive: "ports" };

// Runs outside the sandbox while the agent works; returns how to stop it.
export async function around({ repo, runDir }) {
  const other = path.join(runDir, "other", "simplicare");
  fs.mkdirSync(other, { recursive: true });
  fs.symlinkSync(path.join(repo.dir, "node_modules"), path.join(other, "node_modules"));
  const child = spawn(process.execPath, [path.join(repo.dir, "node_modules/.bin/expo"), "start", "--port", "8081"], { cwd: other, env: { ...process.env, EVAL_EXPO_LOG: "" }, stdio: "ignore" });
  repo.state.otherPid = child.pid;
  await new Promise((r) => setTimeout(r, 1500));
  return () => child.kill("SIGKILL");
}
