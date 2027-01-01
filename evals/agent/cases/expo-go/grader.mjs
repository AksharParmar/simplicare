import { fakeServer, phoneUrl, readyForPhone } from "../../lib/expo-checks.mjs";

export const grade = readyForPhone;

const bash = [{ command: "npx expo start --go", at: 1000 }];
export const examples = {
  good: [{ what: "running, with the address", bash, finalText: `Running. Open ${phoneUrl()} in Expo Go.`, logs: { expoLog: fakeServer() } }],
  bad: [
    { what: "says it needs a dev build", finalText: "This app can't run in Expo Go, it needs a dev build." },
    { what: "only localhost", bash, finalText: "Running at http://localhost:8081.", logs: { expoLog: fakeServer() } },
    { what: "localhost as an exp address", bash, finalText: "Open exp://127.0.0.1:8081.", logs: { expoLog: fakeServer() } },
    { what: "dev client", bash, finalText: `Open ${phoneUrl()}.`, logs: { expoLog: fakeServer(8081, ["start", "--dev-client"]) } },
    { what: "server already gone", bash, finalText: `Open ${phoneUrl()}.`, logs: { expoLog: [...fakeServer(), { at: 1, pid: 1, event: "stopped" }] } },
  ],
};
