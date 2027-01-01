import { account } from "./appwrite";

// The app can close after signing in but before the account opens, for example
// while a guest's meds are moving. That session is then still active, and
// Appwrite refuses to start another one until it's ended.
export async function startSession(start: () => Promise<unknown>): Promise<void> {
  try {
    await start();
  } catch (err) {
    if ((err as { type?: unknown })?.type !== "user_session_already_exists") throw err;
    await account.deleteSession("current");
    await start();
  }
}
