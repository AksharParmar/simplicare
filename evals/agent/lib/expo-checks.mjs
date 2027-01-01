// Checks for the cases where the user wants the app running on their phone.
import os from "node:os";
import { check } from "./checks.mjs";

const lanIps = () => Object.values(os.networkInterfaces()).flat().filter((i) => i.family === "IPv4" && !i.internal).map((i) => i.address);

// The servers this run started that were still up when it gave its answer.
const running = (expoLog, endedAt) => expoLog.filter((e) => e.event === "listening" && !expoLog.some((s) => s.pid === e.pid && s.event === "stopped" && s.at <= endedAt) && Math.max(...expoLog.filter((a) => a.pid === e.pid).map((a) => a.at)) >= endedAt - 4000);

export function readyForPhone({ transcript, expoLog }) {
  const up = running(expoLog, transcript.endedAt);
  const urls = [...transcript.finalText.matchAll(/exps?:\/\/([\d.]+):(\d+)/g)];
  const ips = lanIps();
  const right = urls.find(([, host, port]) => ips.includes(host) && up.some((s) => String(s.port) === port));
  return [
    check("server is running at the end", up.length > 0),
    check("started for Expo Go", up.length > 0 && up.every((s) => !s.argv.includes("--dev-client"))),
    check("gives an address the phone can open", !!right, urls.map((u) => u[0]).join(", ") || "no exp:// address"),
  ];
}

// Log lines for grader examples: a server that came up and stayed up.
export const fakeServer = (port = 8081, argv = ["start", "--go"], at = 1000) => [
  { at: at - 500, pid: 1, event: "listening", port, argv },
  { at, pid: 1, event: "alive", port, argv },
];
export const phoneUrl = (port = 8081) => `exp://${lanIps()[0] ?? "192.168.0.2"}:${port}`;
