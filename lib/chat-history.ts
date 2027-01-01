import { storage } from "../src/utils/storage";
import type { ChatMessage } from "./api/chat";

// Per-account AI chat history, persisted on-device (not on our servers; the
// conversation can reference the user's meds, so keeping it local is the
// privacy-safe choice). Conversations are stored as separate sessions so the
// user can browse previous chats; any session idle for more than a week is
// deleted automatically on load ("expires every week" on a rolling basis).

export const CHAT_RETENTION_DAYS = 7;

const WEEK_MS = CHAT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 20; // hard cap on stored conversations per account
const MAX_MESSAGES = 100; // hard cap on stored turns per conversation

const sessionsKey = (userId: string) => `chat-sessions:${userId}`;
// Pre-sessions storage (single rolling thread), migrated on first load.
const legacyKey = (userId: string) => `chat-history:${userId}`;

type StoredMessage = ChatMessage & { ts: number };

export type ChatSession = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: StoredMessage[];
};

const titleFrom = (messages: ChatMessage[]): string => {
  const first = messages.find((m) => m.role === "user")?.content.trim() ?? "New chat";
  return first.length > 48 ? `${first.slice(0, 48)}…` : first;
};

const byNewest = (a: ChatSession, b: ChatSession) => b.updatedAt - a.updatedAt;

const pruneSessions = (sessions: ChatSession[], now: number): ChatSession[] =>
  sessions
    .filter((s) => s && typeof s.updatedAt === "number" && now - s.updatedAt < WEEK_MS)
    .sort(byNewest)
    .slice(0, MAX_SESSIONS);

// Days until this session is auto-deleted (1..7, floor 0 shouldn't survive load).
export function daysUntilExpiry(session: ChatSession, now = Date.now()): number {
  return Math.max(0, Math.ceil((session.updatedAt + WEEK_MS - now) / (24 * 60 * 60 * 1000)));
}

// Load all of a user's recent (<7 days) chats, newest first, pruning expired
// ones, and migrating the old single-thread format if present.
export async function loadSessions(userId: string): Promise<ChatSession[]> {
  const now = Date.now();
  const raw = await storage.get<ChatSession[]>(sessionsKey(userId), []);
  // Copied: storage hands back its cached array, which must not be mutated.
  const sessions = Array.isArray(raw) ? [...raw] : [];

  const legacy = await storage.get<StoredMessage[]>(legacyKey(userId), []);
  if (Array.isArray(legacy) && legacy.length > 0) {
    const ts = legacy[legacy.length - 1]?.ts ?? now;
    sessions.push({
      id: `legacy-${ts}`,
      title: titleFrom(legacy),
      createdAt: legacy[0]?.ts ?? ts,
      updatedAt: ts,
      messages: legacy,
    });
    await storage.set(legacyKey(userId), []);
  }

  const pruned = pruneSessions(sessions, now);
  if (pruned.length !== sessions.length || legacy.length > 0) {
    await storage.set(sessionsKey(userId), pruned);
  }
  return pruned;
}

// Persist a conversation into its session (creating one when `sessionId` is
// null) and return the session id. Chat is append-only, so existing turns keep
// their original timestamps, so the rolling 7-day window stays honest.
export async function saveSession(
  userId: string,
  sessionId: string | null,
  messages: ChatMessage[]
): Promise<string> {
  const now = Date.now();
  const sessions = await loadSessions(userId);
  const existing = sessionId ? sessions.find((s) => s.id === sessionId) : undefined;

  const stored: StoredMessage[] = messages
    .map((m, i) => ({
      role: m.role,
      content: m.content,
      ts: typeof existing?.messages[i]?.ts === "number" ? existing.messages[i].ts : now,
    }))
    .slice(-MAX_MESSAGES);

  const session: ChatSession = {
    id: existing?.id ?? `${now}-${Math.random().toString(36).slice(2, 8)}`,
    title: titleFrom(messages),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    messages: stored,
  };

  const next = pruneSessions(
    [session, ...sessions.filter((s) => s.id !== session.id)],
    now
  );
  await storage.set(sessionsKey(userId), next);
  return session.id;
}

export async function deleteSession(userId: string, sessionId: string): Promise<void> {
  const sessions = await loadSessions(userId);
  await storage.set(
    sessionsKey(userId),
    sessions.filter((s) => s.id !== sessionId)
  );
}

// Wipes everything (used when an account signs out / is deleted).
export async function clearChatHistory(userId: string): Promise<void> {
  await storage.set(sessionsKey(userId), []);
  await storage.set(legacyKey(userId), []);
}
