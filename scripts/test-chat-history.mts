// Tests for functions/chat/src/history.js. Run: node --experimental-strip-types scripts/test-chat-history.mts
import assert from "node:assert/strict";
import { sanitizeMessages } from "../functions/chat/src/history.js";

let n = 0;
const test = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };
// Alternating question, answer, question...
const chat = (length: number) => Array.from({ length }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `m${i + 1}` }));

for (const [length, sent, first] of [[1, 1, "m1"], [11, 11, "m1"], [13, 11, "m3"], [15, 11, "m5"]] as const) {
  test(`${length} messages → ${sent} sent, from a question to the newest question`, () => {
    const out = sanitizeMessages(chat(length));
    assert.equal(out.length, sent);
    assert.deepEqual(out[0], { role: "user", content: first });
    assert.deepEqual(out.at(-1), { role: "user", content: `m${length}` });
  });
}

// The app never sends these (they end with an answer, which main.js refuses),
// but the cut must not change that ending.
for (const length of [12, 14]) {
  test(`${length} messages ending in an answer still end in that answer`, () => {
    const out = sanitizeMessages(chat(length));
    assert.equal(out.length, 12);
    assert.equal(out[0].role, "user");
    assert.deepEqual(out.at(-1), { role: "assistant", content: `m${length}` });
  });
}

test("two questions in a row at the cut are both kept", () => {
  const out = sanitizeMessages([...chat(4), { role: "user", content: "a" }, ...chat(11)]);
  assert.equal(out.length, 12);
  assert.deepEqual(out.slice(0, 2).map((m) => m.content), ["a", "m1"]);
});

test("nothing usable → nothing sent", () => {
  assert.deepEqual(sanitizeMessages(undefined), []);
  assert.deepEqual(sanitizeMessages([{ role: "assistant", content: "hi" }]), []);
  assert.deepEqual(sanitizeMessages([{ role: "system", content: "x" }, { role: "user", content: "  " }, null]), []);
});

test("long messages are cut to 4,000 characters", () => {
  assert.equal(sanitizeMessages([{ role: "user", content: "x".repeat(5000) }])[0].content.length, 4000);
});

console.log(`\n${n} passed`);
