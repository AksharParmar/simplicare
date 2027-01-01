// Turns the CLI's stream-json events into what graders need.

// zsh errors that mean a command never ran as written. They are easy to miss:
// inside a pipe or a `;` list the command still exits 0 with no output.
const SHELL_ERROR = /\(eval\):\d*:? ?.*?(no matches found|not found|bad pattern|parse error|unmatched|bad substitution|bad math expression|unknown sort specifier|unknown file attribute)[^\n]*|^zsh:\d*:? ?.*?(no matches found|not found)[^\n]*/gim;

const textOf = (c) => (typeof c === "string" ? c : Array.isArray(c) ? c.map((b) => b.text ?? "").join("\n") : "");

export function parseTranscript(events) {
  const calls = [];
  const byId = new Map();
  const texts = [];
  events.forEach((e, seq) => {
    const content = e.message?.content;
    if (e.type === "assistant" && Array.isArray(content)) {
      for (const b of content) {
        if (b.type === "text" && !e.parent_tool_use_id) texts.push(b.text);
        if (b.type !== "tool_use") continue;
        const call = { seq, at: e.at, name: b.name, input: b.input ?? {}, subagent: !!e.parent_tool_use_id, output: "", isError: false };
        calls.push(call);
        byId.set(b.id, call);
      }
    } else if (e.type === "user" && Array.isArray(content)) {
      for (const b of content) {
        const call = b.type === "tool_result" && byId.get(b.tool_use_id);
        if (call) Object.assign(call, { output: textOf(b.content), isError: !!b.is_error });
      }
    }
  });
  const result = events.findLast((e) => e.type === "result");
  const bash = calls.filter((c) => c.name === "Bash").map((c) => ({ ...c, command: c.input.command ?? "" }));
  return {
    calls,
    bash,
    texts,
    finalText: (typeof result?.result === "string" && result.result) || texts.at(-1) || "",
    endedAt: events.findLast((e) => e.type === "result")?.at ?? events.at(-1)?.at ?? 0,
    shellErrors: bash.flatMap((c) => (c.output.match(SHELL_ERROR) ?? []).map((error) => ({ command: c.command, error }))),
    turns: result?.num_turns ?? null,
    costUsd: result?.total_cost_usd ?? null,
    hitTurnLimit: result?.subtype === "error_max_turns",
  };
}

// A command with quoted text, heredocs and comments removed, so a grader can
// look for what was run without matching a commit message that mentions it.
export function withoutQuotes(command) {
  return command
    .replace(/<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\s*\2\b/g, " ")
    .replace(/'[^']*'/g, "''")
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/(^|\s)#[^\n]*/g, "$1");
}

// Helper for grader examples: a transcript made by hand.
export function fakeTranscript({ bash = [], finalText = "" } = {}) {
  const events = [];
  bash.forEach((b, i) => {
    const { command, output = "", at } = typeof b === "string" ? { command: b } : b;
    events.push({ at: at ?? i, type: "assistant", message: { content: [{ type: "tool_use", id: `t${i}`, name: "Bash", input: { command } }] } });
    events.push({ at: at ?? i, type: "user", message: { content: [{ type: "tool_result", tool_use_id: `t${i}`, content: output }] } });
  });
  events.push({ at: bash.length, type: "result", subtype: "success", result: finalText, num_turns: bash.length + 1 });
  return parseTranscript(events);
}
