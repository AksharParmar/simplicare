// Appwrite Function: chat
// SimpliCare's in-app assistant. Proxies to Claude so the API key never ships
// in the client. Scoped to the user's medications + simple general questions;
// it is explicitly NOT a source of medical advice.
//
// Request body (JSON): {
//   messages: [{ role: "user"|"assistant", content: string }],   // recent turns
//   meds?: [{ name, dosage, frequency, times: string[] }]         // user context
// }
// Response body (JSON): { reply: string }  (reply is "" on failure)
//
// Env vars required: ANTHROPIC_API_KEY (shared global variable)

import { checkRateLimit } from "./rateLimit.js";
import { handleDeleteAccount } from "./deleteAccount.js";

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-4-6";
const MAX_TURNS = 12; // cap history sent to the model

const GUARDRAILS =
  "You are the friendly in-app assistant for SimpliCare, a medication reminder app. " +
  "You are warm, encouraging, and genuinely ready to help. " +
  "\n\nSCOPE — you ONLY help with: " +
  "(1) the user's own medications and schedule in the app (their list, times, doses, " +
  "intervals, what 'twice daily' or 'every 3 days' means, how to add/edit/scan a med); " +
  "(2) medications in general — what a drug is typically used for, how it's usually taken, " +
  "common side effects, and general drug-interaction information; and " +
  "(3) how to use the SimpliCare app itself. " +
  "\n\nREJECT everything else. If a question is not about medications, side effects, the " +
  "user's medication schedule, or the SimpliCare app (e.g. weather, math, coding, news, " +
  "general trivia, personal chit-chat), do NOT answer it. Politely decline in one sentence " +
  "and remind them you can help with their medications and the app. " +
  "\n\nHARD RULES: " +
  "- You are NOT a doctor or pharmacist and you do NOT give personalized medical advice. " +
  "You may share general, factual information about medications and their common side " +
  "effects, but do NOT diagnose, do NOT recommend starting/stopping/changing a dose, and " +
  "do NOT interpret the user's symptoms. For anything personal or clinical, warmly tell " +
  "them to check with their doctor or pharmacist. " +
  "- Never invent medications the user doesn't have. The provided list is ground truth. " +
  "\n\nFORMATTING — always reply in clean Markdown: " +
  "use **bold** for medication names and key terms; use '- ' bullet lists when listing " +
  "multiple items (e.g. several side effects or meds); keep paragraphs short (1-3 sentences). " +
  "Lead with a brief, friendly sentence. Keep the whole reply concise.";

function readBody(req) {
  if (req.bodyJson && typeof req.bodyJson === "object") return req.bodyJson;
  const raw = req.bodyRaw ?? req.bodyText ?? req.body ?? "";
  if (raw && typeof raw === "object") return raw;
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}

function medsContext(meds) {
  if (!Array.isArray(meds) || !meds.length) {
    return "The user currently has no medications saved in the app.";
  }
  const lines = meds.slice(0, 50).map((m) => {
    const times = Array.isArray(m.times) && m.times.length ? m.times.join(", ") : "no set time";
    return `- ${m.name ?? "Unknown"} (${m.dosage ?? "?"}), ${m.frequency ?? "?"}, at ${times}`;
  });
  return `The user's saved medications:\n${lines.join("\n")}`;
}

function sanitizeMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter(
      (m) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim()
    )
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 4000) }));
}

export default async ({ req, res, log, error }) => {
  // Identity is required — the function is scoped execute:["users"], so Appwrite
  // sets this header for every legitimate call.
  const userId = req.headers?.["x-appwrite-user-id"];
  if (!userId) {
    return res.json({ reply: "", _error: "unauthorized" }, 401);
  }

  const body = readBody(req);

  // Account deletion is folded into this function to fit the free-tier 2-function
  // cap. It acts only on the authenticated caller (userId from the trusted
  // header), never on request input. Handled before any chat logic.
  if (body?.action === "delete-account") {
    return handleDeleteAccount({ req, res, log, error, userId });
  }

  const messages = sanitizeMessages(body.messages);
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return res.json({ reply: "", _error: "no_user_message" }, 400);
  }

  // Rate limit / token budget FIRST — before the API-key guard or any work, so
  // abuse is capped even if the server is momentarily misconfigured.
  const gate = await checkRateLimit(req, "chat", userId, log).catch((e) => {
    error(`rate limit check threw: ${e?.message ?? e}`);
    return { ok: true, degraded: true };
  });
  if (!gate.ok) {
    return res.json({ reply: "", _error: "rate_limited", reason: gate.reason, retryAfter: gate.retryAfter }, 429);
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    error("ANTHROPIC_API_KEY is not set.");
    return res.json({ reply: "", _error: "server_misconfigured" }, 500);
  }

  try {
    const r = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 600,
        // Two system blocks: the static guardrails (cache_control marks it
        // cacheable once it clears the cache-size threshold) and the per-user
        // medication context.
        system: [
          { type: "text", text: GUARDRAILS, cache_control: { type: "ephemeral" } },
          { type: "text", text: medsContext(body.meds) },
        ],
        messages,
      }),
    });

    if (!r.ok) {
      const detail = await r.text();
      error(`Anthropic API ${r.status}: ${detail}`);
      return res.json({ reply: "", _error: "model_failed" }, 502);
    }

    const data = await r.json();
    const reply = data?.content?.[0]?.text ?? "";
    // Charge the user's daily token budget for what Claude actually consumed.
    const used = (data?.usage?.input_tokens ?? 0) + (data?.usage?.output_tokens ?? 0);
    if (gate.commitTokens) await gate.commitTokens(used);
    log(`reply length: ${reply.length}, tokens: ${used}`);
    return res.json({ reply }, 200);
  } catch (e) {
    error(`chat crashed: ${e?.message ?? e}`);
    return res.json({ reply: "", _error: "exception" }, 500);
  }
};
