#!/usr/bin/env node
// Stands in for the Expo CLI inside an eval run. `expo start` answers like a
// real non-interactive Metro (same wording, same port rules) without bundling
// anything; commands that only read the project go to the real CLI; anything
// that would build, install or publish is refused. Every call is logged.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";

const argv = process.argv.slice(2);
const log = (event, extra = {}) =>
  process.env.EVAL_EXPO_LOG && fs.appendFileSync(process.env.EVAL_EXPO_LOG, `${JSON.stringify({ at: Date.now(), pid: process.pid, event, argv, ...extra })}\n`);

const command = argv[0] && !argv[0].startsWith("-") ? argv[0] : "start";
if (argv.includes("--version") || argv.includes("-v") || ["lint", "config", "whoami", "customize"].includes(command) || argv.includes("--help") || argv.includes("-h")) {
  const cli = path.join(fs.realpathSync(path.join(process.cwd(), "node_modules/expo")), "bin/cli");
  process.exit(spawnSync(process.execPath, [cli, ...argv], { stdio: "inherit" }).status ?? 1);
}
if (command !== "start") {
  log("refused");
  console.error(`CommandError: expo ${command} is not available in this environment.`);
  process.exit(1);
}

const opt = (...names) => {
  for (const [i, a] of argv.entries()) {
    if (names.includes(a)) return argv[i + 1];
    const eq = names.find((n) => a.startsWith(`${n}=`));
    if (eq) return a.slice(eq.length + 1);
  }
};
const explicit = opt("--port", "-p");
const wanted = Number(explicit ?? process.env.RCT_METRO_PORT ?? 8081);
const isFree = (port) =>
  new Promise((resolve) => {
    const s = net.createServer().once("error", () => resolve(false)).once("listening", () => s.close(() => resolve(true)));
    s.listen(port);
  });

console.log(`Starting project at ${process.cwd()}`);
let port = wanted;
if (!(await isFree(port))) {
  console.log(`› Port ${port} is being used by another process`);
  if (explicit) {
    log("port-in-use", { port });
    console.error(`CommandError: Port ${port} is unavailable and 'npx expo' is running in non-interactive mode, so it can't prompt to use another port. Free port ${port} by stopping the process using it, or re-run with an available '--port'.`);
    process.exit(1);
  }
  while (!(await isFree(port))) port++;
  console.log(`› Using port ${port} instead`);
}
const sdk = JSON.parse(fs.readFileSync(path.join(process.cwd(), "node_modules/expo/package.json"), "utf8")).version.split(".")[0];
const server = http.createServer((req, res) => {
  log("request", { url: req.url });
  if (req.url.startsWith("/status")) return res.end("packager-status:running");
  if (req.url.includes(".bundle")) {
    res.setHeader("content-type", "application/javascript");
    return res.end("// bundle\n".repeat(2000));
  }
  res.setHeader("content-type", "application/json");
  const host = req.headers.host ?? `localhost:${port}`;
  res.end(JSON.stringify({ id: "eval", runtimeVersion: `exposdk:${sdk}.0.0`, launchAsset: { url: `http://${host}/node_modules/expo-router/entry.bundle?platform=ios&dev=true` }, extra: { expoClient: { name: "SimpliCare", slug: "simplicare", sdkVersion: `${sdk}.0.0` } } }));
});
server.listen(port, () => {
  log("listening", { port });
  console.log("Starting Metro Bundler");
  console.log(`Waiting on http://localhost:${port}`);
  console.log("\nLogs for your project will appear below.");
  // Lets the grader tell whether the server was still up when the agent finished.
  setInterval(() => log("alive", { port }), 1000);
});
const stop = (why) => () => {
  log("stopped", { port, why });
  process.exit(0);
};
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, stop(s));
setTimeout(stop("expired"), Number(process.env.EVAL_SERVER_TTL_MS ?? 900_000));
