import { account } from "./appwrite";

// True while a sign-in has its session but the account isn't open yet.
let opening = false;

/**
 * Starts a session with `start`, then opens the account with `open`.
 *
 * The app can close in between, for example while a guest's meds are moving.
 * That session is then still active, and Appwrite refuses to start another
 * one until it's ended, so end it and try again. The exception is a session
 * that an earlier sign-in is still opening: ending that one would leave the
 * app showing one account on the other's session.
 */
export async function withSession<T>(start: () => Promise<unknown>, open: () => Promise<T>): Promise<T> {
  // That sign-in may be done by the time this one is refused.
  const busy = opening;
  try {
    await start();
  } catch (err) {
    if ((err as { type?: unknown })?.type !== "user_session_already_exists" || busy || opening) throw err;
    await account.deleteSession("current");
    await start();
  }
  opening = true;
  try {
    return await open();
  } finally {
    opening = false;
  }
}
