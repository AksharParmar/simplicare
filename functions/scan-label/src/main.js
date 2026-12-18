// Appwrite Function: scan-label
// Receives a base64 JPEG of a prescription label, asks Claude vision to extract
// structured fields, and returns ONLY JSON the client can use to prefill the form.
//
// Request body (JSON): { "imageBase64": "<base64 jpeg, no data: prefix>" }
// Response body (JSON): {
//   name, dosage, frequency ("once"|"twice"|"thrice"|"custom"|null),
//   customFrequency, timeHHmm ("HH:mm" 24h), note
// }  — every field may be null.
//
// Env vars required: ANTHROPIC_API_KEY

import { checkRateLimit, isEmailVerified } from "./rateLimit.js";

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-4-6";

// Hard cap on the base64 image payload (~2M chars ≈ 1.5MB binary). The client
// resizes/compresses before sending; this rejects hand-crafted oversized
// requests that would otherwise run up Claude vision cost.
const MAX_IMAGE_B64 = 2_000_000;
const MAX_TEXT = 200; // cap on any string field the model returns
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

// The shape we always return, so the client can prefill defensively.
const EMPTY = {
  name: null,
  dosage: null,
  frequency: null,
  customFrequency: null,
  timeHHmm: null,
  times: null,
  note: null,
};

const PROMPT =
  "You are reading a photo of a prescription / medication label. " +
  "Extract the medication details and return ONLY a JSON object, no prose, no markdown fences. " +
  "Schema: " +
  '{"name":string|null,"dosage":string|null,' +
  '"frequency":"once"|"twice"|"thrice"|"custom"|null,' +
  '"customFrequency":string|null,"timeHHmm":"HH:mm"|null,' +
  '"times":["HH:mm"]|null,"note":string|null}. ' +
  "Rules: " +
  "- name: the drug/brand name only (e.g. 'Metformin'). " +
  "- dosage: strength or amount per dose, like '500 mg' or '1 tablet'. " +
  "- frequency: map 'once daily' -> 'once', 'twice daily'/'BID' -> 'twice', " +
  "'three times daily'/'TID' -> 'thrice'. Anything else (e.g. 'every 8 hours', " +
  "'weekly') -> 'custom' and put the human phrase in customFrequency. " +
  "- times: an array of 24-hour dose times the label actually states (e.g. " +
  "'8am and 8pm' -> ['08:00','20:00']). If the label gives a count but no clock " +
  "times, return null and let the app pick defaults. " +
  "- timeHHmm: the first/primary dose time (e.g. 'at bedtime' -> '21:00', " +
  "'in the morning' -> '08:00'); otherwise null. " +
  "- note: any extra instruction worth keeping (e.g. 'take with food'), else null. " +
  "Use null for anything you cannot read with confidence. Do not guess the drug name.";

function readBody(req) {
  // open-runtimes exposes the body a few different ways across versions.
  if (req.bodyJson && typeof req.bodyJson === "object") return req.bodyJson;
  const raw = req.bodyRaw ?? req.bodyText ?? req.body ?? "";
  if (raw && typeof raw === "object") return raw;
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}

// Pull the first {...} block out of the model's text and parse it.
function extractJson(text) {
  if (!text) return null;
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

// Model output is untrusted: keep only short strings and well-formed times.
function str(v) {
  if (typeof v !== "string") return null;
  const s = v.trim().slice(0, MAX_TEXT);
  return s || null;
}

function coerce(parsed) {
  if (!parsed || typeof parsed !== "object") return { ...EMPTY };
  const out = {
    ...EMPTY,
    name: str(parsed.name),
    dosage: str(parsed.dosage),
    frequency: str(parsed.frequency),
    customFrequency: str(parsed.customFrequency),
    timeHHmm: str(parsed.timeHHmm),
    note: str(parsed.note),
  };
  const allowed = ["once", "twice", "thrice", "custom"];
  if (out.frequency && !allowed.includes(out.frequency)) out.frequency = "custom";
  if (out.timeHHmm && !HHMM.test(out.timeHHmm)) out.timeHHmm = null;
  // times must be an array of valid HH:mm strings, else null.
  if (Array.isArray(parsed.times)) {
    const valid = parsed.times.slice(0, 12).filter((t) => typeof t === "string" && HHMM.test(t));
    out.times = valid.length ? valid : null;
  }
  return out;
}

export default async ({ req, res, log, error }) => {
  const userId = req.headers?.["x-appwrite-user-id"];
  if (!userId) {
    return res.json({ ...EMPTY, _error: "unauthorized" }, 401);
  }

  const body = readBody(req);
  const imageBase64 = body.imageBase64;
  if (!imageBase64 || typeof imageBase64 !== "string") {
    return res.json({ ...EMPTY, _error: "missing_image" }, 400);
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(imageBase64)) {
    return res.json({ ...EMPTY, _error: "bad_image" }, 400);
  }
  if (imageBase64.length > MAX_IMAGE_B64) {
    return res.json({ ...EMPTY, _error: "image_too_large" }, 413);
  }

  // Only verified accounts may spend Claude tokens (see chat/src/main.js).
  try {
    if (!(await isEmailVerified(req, userId))) {
      return res.json({ ...EMPTY, _error: "email_unverified" }, 403);
    }
  } catch (e) {
    error(`verification lookup failed: ${e?.message ?? e}`);
    return res.json({ ...EMPTY, _error: "unavailable" }, 503);
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    error("ANTHROPIC_API_KEY is not set on the function.");
    return res.json({ ...EMPTY, _error: "server_misconfigured" }, 500);
  }

  // Rate limit / token budget. Fails closed if the limiter store is down.
  const gate = await checkRateLimit(req, "scan-label", userId, log).catch((e) => {
    error(`rate limit check threw: ${e?.message ?? e}`);
    return { ok: false, status: 503, reason: "limiter_unavailable", retryAfter: 30 };
  });
  if (!gate.ok) {
    return res.json(
      { ...EMPTY, _error: "rate_limited", reason: gate.reason, retryAfter: gate.retryAfter },
      gate.status ?? 429
    );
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
        max_tokens: 400,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: "image/jpeg", data: imageBase64 },
              },
              { type: "text", text: PROMPT },
            ],
          },
        ],
      }),
    });

    if (!r.ok) {
      const detail = await r.text();
      error(`Anthropic API ${r.status}: ${detail.slice(0, 500)}`);
      return res.json({ ...EMPTY, _error: "vision_failed" }, 502);
    }

    const data = await r.json();
    const text = data?.content?.[0]?.text ?? "";
    const used = (data?.usage?.input_tokens ?? 0) + (data?.usage?.output_tokens ?? 0);
    if (gate.commitTokens) await gate.commitTokens(used);
    const parsed = coerce(extractJson(text));
    // Don't log label contents (medication names are health data) — only
    // which fields came back.
    const found = Object.keys(parsed).filter((k) => parsed[k] !== null);
    log(`scan ok: fields=[${found.join(",")}] tokens=${used}`);
    return res.json(parsed, 200);
  } catch (e) {
    error(`scan-label crashed: ${e?.message ?? e}`);
    return res.json({ ...EMPTY, _error: "exception" }, 500);
  } finally {
    await gate.release?.();
  }
};
