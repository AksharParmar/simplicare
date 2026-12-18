import { CHAT_FUNCTION_ID, functions } from "../appwrite";
import type { Medication } from "./medications";

export type ChatRole = "user" | "assistant";
export type ChatMessage = { role: ChatRole; content: string };

// Compact med context the assistant uses as ground truth.
function medsPayload(meds: Medication[]) {
  return meds.map((m) => ({
    name: m.name,
    dosage: m.dosage,
    frequency: m.freq,
    times: m.times,
  }));
}

/**
 * Send the conversation to the `chat` Appwrite Function and return the reply.
 * Returns null on any failure so the UI can show a friendly fallback.
 */
export async function sendChat(messages: ChatMessage[], meds: Medication[]): Promise<string | null> {
  try {
    const execution = await functions.createExecution(
      CHAT_FUNCTION_ID,
      JSON.stringify({ messages, meds: medsPayload(meds) }),
      false // synchronous
    );
    if (execution.responseStatusCode >= 400 || !execution.responseBody) return null;
    const parsed = JSON.parse(execution.responseBody) as { reply?: string; _error?: string };
    if (parsed._error || !parsed.reply) return null;
    return parsed.reply;
  } catch {
    return null;
  }
}
