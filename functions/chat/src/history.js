const MAX_TURNS = 12; // cap history sent to the model

// The recent turns worth sending. The cut can land just after a question,
// which would leave its answer at the front of the list with nothing before
// it, so leading answers are dropped: the conversation always opens with the
// user.
export function sanitizeMessages(messages) {
  if (!Array.isArray(messages)) return [];
  const recent = messages
    .filter(
      (m) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim()
    )
    .slice(-MAX_TURNS);
  const start = recent.findIndex((m) => m.role === "user");
  return start < 0
    ? []
    : recent.slice(start).map((m) => ({ role: m.role, content: m.content.trim().slice(0, 4000) }));
}
