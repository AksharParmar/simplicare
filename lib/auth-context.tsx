// Auth provider: local (guest) vs cloud user, sign-up/in/out, account deletion, password reset & email verification.
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";
import { ID, OAuthProvider } from "react-native-appwrite";
import { authErrorMessage } from "./api/cloud-errors";
import { CHAT_FUNCTION_ID, PROJECT_ID, account, functions } from "./appwrite";
import { clearChatHistory } from "./chat-history";
import { countLocalMeds, migrateLocalToCloud, type MigrationResult } from "./migration";
import { cancelAllReminders } from "./notifications";
import { clearLocalProfilePhoto } from "./photo-service";
import { withSession } from "./start-session";
import { storage } from "../src/utils/storage";

export type AppUser =
  | { kind: "local"; id: "local"; name: string }
  | { kind: "cloud"; id: string; name: string; email: string; emailVerified: boolean };

type AuthMode = "local" | "cloud";

export type SignUpResult = {
  error: string | null;
  migration?: MigrationResult | null;
};

export type SocialProvider = "google" | "apple";

export type SocialSignInResult = {
  error: string | null;
  // The user closed the browser sheet; not an error worth showing.
  cancelled?: boolean;
  // First sign-in with this provider created the account just now.
  isNewAccount?: boolean;
  migration?: MigrationResult | null;
};

type AuthContextType = {
  user: AppUser | null;
  isLocal: boolean;
  isLoadingUser: boolean;
  signUp: (params: { email: string; password: string; name?: string }) => Promise<SignUpResult>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signInWithProvider: (provider: SocialProvider) => Promise<SocialSignInResult>;
  // Name is optional: onboarding doesn't ask for one; it can be set later.
  useLocal: (name?: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<string | null>;
  refreshUser: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<string | null>;
  sendEmailVerification: () => Promise<string | null>;
  updateLocalName: (name: string) => Promise<void>;
};

// Appwrite account -> AppUser. emailVerified gates the AI features (the
// functions enforce it server-side too).
function cloudUser(me: { $id: string; name: string; email: string; emailVerification: boolean }): AppUser {
  return { kind: "cloud", id: me.$id, name: me.name, email: me.email, emailVerified: me.emailVerification };
}

// Where the links in Appwrite's verification / recovery emails point. These are
// pages on the landing site that finish the flow over Appwrite's REST API.
// Appwrite rejects our simplicaremobile:// scheme as a redirect URL (it only
// allows hosts registered as Web platforms), and most mail apps won't open
// custom schemes anyway. The host must be a Web platform in the Appwrite project.
const AUTH_LINK_BASE = "https://simplicare-landing-site.vercel.app";

// An account whose record is younger than this when OAuth completes was created
// by that very sign-in (Appwrite makes the user on first OAuth callback).
const NEW_ACCOUNT_WINDOW_MS = 2 * 60 * 1000;

// Signing in to an account that already exists while guest meds sit on this
// device: ask before merging them in (the account may already have them), and
// never silently leave them behind out of sight.
async function offerToMoveGuestMeds(cloudUserId: string): Promise<void> {
  const count = await countLocalMeds();
  if (count === 0) return;
  const move = await new Promise<boolean>((resolve) => {
    const what = count === 1 ? "1 medication" : `${count} medications`;
    Alert.alert(
      `Move ${what} into your account?`,
      `You added ${what} on this phone without an account. Move ${count === 1 ? "it" : "them"} into this account, or keep ${count === 1 ? "it" : "them"} on this phone only.`,
      [
        { text: "Keep on this phone", style: "cancel", onPress: () => resolve(false) },
        { text: "Move", onPress: () => resolve(true) },
      ],
      { cancelable: false }
    );
  });
  if (move) await moveGuestMeds(cloudUserId);
}

// Never throws: whatever didn't move is still on this phone, so say so and
// carry on signing in.
async function moveGuestMeds(cloudUserId: string): Promise<MigrationResult | null> {
  try {
    const result = await migrateLocalToCloud(cloudUserId);
    if (result?.partial) {
      Alert.alert(
        "Some medications didn't move",
        "They're still on this phone, but won't remind you until they move. Sign in again later to try moving them."
      );
    }
    return result;
  } catch (err) {
    if (__DEV__) console.warn("[auth] moving guest meds failed", err);
    Alert.alert(
      "Couldn't move your medications",
      "They're still on this phone, but won't remind you until they move. Sign in again later to try again."
    );
    return null;
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const KEY_AUTH_MODE = "auth_mode";
const KEY_LOCAL_NAME = "local-user-name";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState<boolean>(true);

  useEffect(() => {
    bootstrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bootstrap = async () => {
    setIsLoadingUser(true);
    try {
      const mode = await storage.get<AuthMode | null>(KEY_AUTH_MODE, null);
      if (mode === "local") {
        const name = await storage.get<string>(KEY_LOCAL_NAME, "");
        setUser({ kind: "local", id: "local", name });
      } else if (mode === "cloud") {
        try {
          const me = await account.get();
          setUser(cloudUser(me));
        } catch {
          await storage.set<AuthMode | null>(KEY_AUTH_MODE, null);
          setUser(null);
        }
      } else {
        // No mode set yet; fall back to detecting any existing cloud session.
        try {
          const me = await account.get();
          await storage.set<AuthMode>(KEY_AUTH_MODE, "cloud");
          setUser(cloudUser(me));
        } catch {
          setUser(null);
        }
      }
    } finally {
      setIsLoadingUser(false);
    }
  };

  const refreshUser = async () => {
    if (user?.kind === "local") {
      const name = await storage.get<string>(KEY_LOCAL_NAME, user.name);
      setUser({ kind: "local", id: "local", name });
      return;
    }
    try {
      const me = await account.get();
      setUser(cloudUser(me));
    } catch {
      setUser(null);
    }
  };

  const signUp: AuthContextType["signUp"] = async ({ email, password, name }) => {
    try {
      const e = email.trim().toLowerCase();
      // Passwords are used exactly as typed, never trimmed.
      const p = password;
      const n = (name ?? "").trim();
      await account.create(ID.unique(), e, p, n || undefined);
      return await withSession(
        () => account.createEmailPasswordSession(e, p),
        async () => {
          const me = await account.get();

          // If the user was in local mode before signing up, move their data
          // over before flipping the mode flag. Failures here don't block
          // sign-up. Reminders for the migrated meds are rescheduled by
          // ReminderSync once the user is set.
          const migration = await moveGuestMeds(me.$id);

          await storage.set<AuthMode>(KEY_AUTH_MODE, "cloud");
          setUser(cloudUser(me));
          return { error: null, migration };
        }
      );
    } catch (err) {
      return { error: authErrorMessage(err, "sign-up") };
    }
  };

  const signIn: AuthContextType["signIn"] = async (email, password) => {
    try {
      const e = email.trim().toLowerCase();
      return await withSession(
        async () => {
          try {
            await account.createEmailPasswordSession(e, password);
          } catch (err) {
            // Older builds trimmed passwords at sign-up, so an account created
            // with surrounding spaces stored the trimmed form. Retry with it.
            if (password === password.trim()) throw err;
            await account.createEmailPasswordSession(e, password.trim());
          }
        },
        async () => {
          const me = await account.get();
          await offerToMoveGuestMeds(me.$id);
          await storage.set<AuthMode>(KEY_AUTH_MODE, "cloud");
          setUser(cloudUser(me));
          return null;
        }
      );
    } catch (err) {
      return authErrorMessage(err, "sign-in");
    }
  };

  // Google / Apple via Appwrite's OAuth2 flow. The provider's consent page runs
  // in a system browser sheet; Appwrite then redirects to
  // appwrite-callback-<project>:// with a one-time { userId, secret }, which we
  // trade for a session. Appwrite marks the email verified when the provider
  // vouches for it, which is what unlocks the AI features server-side.
  const signInWithProvider: AuthContextType["signInWithProvider"] = async (provider) => {
    try {
      const callback = `appwrite-callback-${PROJECT_ID}://`;
      const url = account.createOAuth2Token(
        provider === "google" ? OAuthProvider.Google : OAuthProvider.Apple,
        callback,
        callback
      );
      if (!url) return { error: "Couldn't start sign-in." };

      const result = await WebBrowser.openAuthSessionAsync(url.toString(), callback);
      if (result.type !== "success") return { error: null, cancelled: true };

      const params = Linking.parse(result.url).queryParams ?? {};
      const userId = typeof params.userId === "string" ? params.userId : "";
      const secret = typeof params.secret === "string" ? params.secret : "";
      if (!userId || !secret) {
        return { error: "Sign-in didn't complete. Please try again." };
      }

      return await withSession(
        () => account.createSession(userId, secret),
        async () => {
          const me = await account.get();
          const isNewAccount = Date.now() - new Date(me.registration).getTime() < NEW_ACCOUNT_WINDOW_MS;

          // Same hand-off as email sign-up: a guest upgrading brings their data.
          let migration: MigrationResult | null = null;
          if (isNewAccount) {
            migration = await moveGuestMeds(me.$id);
          } else {
            await offerToMoveGuestMeds(me.$id);
          }

          await storage.set<AuthMode>(KEY_AUTH_MODE, "cloud");
          setUser(cloudUser(me));
          return { error: null, isNewAccount, migration };
        }
      );
    } catch (err) {
      return { error: authErrorMessage(err, "sign-in") };
    }
  };

  // No name given: keep the current guest's name rather than wiping it (e.g.
  // a guest who opened sign-in and chose to carry on without an account).
  const useLocal: AuthContextType["useLocal"] = async (name) => {
    const trimmed =
      name !== undefined ? name.trim() : user?.kind === "local" ? user.name : "";
    await storage.set<AuthMode>(KEY_AUTH_MODE, "local");
    await storage.set<string>(KEY_LOCAL_NAME, trimmed);
    setUser({ kind: "local", id: "local", name: trimmed });
  };

  const updateLocalName: AuthContextType["updateLocalName"] = async (name) => {
    if (user?.kind !== "local") return;
    const trimmed = name.trim();
    if (!trimmed) return;
    await storage.set<string>(KEY_LOCAL_NAME, trimmed);
    setUser({ kind: "local", id: "local", name: trimmed });
  };

  const signOut = async () => {
    const wasLocal = user?.kind === "local";
    // Scheduled reminders carry med names, so don't leave them firing on the
    // device once nobody is signed in. They're rescheduled on next sign-in.
    await cancelAllReminders();
    if (user?.kind === "cloud") {
      await clearChatHistory(user.id);
      try {
        await account.deleteSession("current");
      } catch {
        /* ignore */
      }
    }
    await storage.set<AuthMode | null>(KEY_AUTH_MODE, null);
    setUser(null);
    // Local mode's photo lives on this device only; clear it so the next
    // local user (different name) doesn't inherit the previous photo. Cloud
    // photos live on Appwrite and reload automatically per account.
    if (wasLocal) {
      await clearLocalProfilePhoto();
    }
  };

  // Calls the `delete-account` function, which purges the user's cloud data
  // and deletes the user record server-side (the client SDK can't self-delete).
  // Returns null on success, or an error message for the UI.
  const deleteAccount: AuthContextType["deleteAccount"] = async () => {
    if (user?.kind !== "cloud") return "No cloud account to delete.";
    try {
      const execution = await functions.createExecution(
        CHAT_FUNCTION_ID,
        JSON.stringify({ action: "delete-account" }),
        false // synchronous: we need to know it worked before clearing state
      );
      let ok = execution.responseStatusCode < 400;
      try {
        const parsed = JSON.parse(execution.responseBody || "{}") as { ok?: boolean };
        ok = ok && parsed.ok === true;
      } catch {
        ok = false;
      }
      if (!ok) return "Couldn't delete your account. Please try again or contact support.";
    } catch {
      return "Couldn't delete your account. Please check your connection and try again.";
    }
    // The user record is gone, so every session is already invalid; just
    // clear local state. deleteSession would 401; don't bother.
    await cancelAllReminders();
    await clearChatHistory(user.id);
    await storage.set<AuthMode | null>(KEY_AUTH_MODE, null);
    setUser(null);
    return null;
  };

  const requestPasswordReset: AuthContextType["requestPasswordReset"] = async (email) => {
    try {
      await account.createRecovery(email.trim().toLowerCase(), `${AUTH_LINK_BASE}/reset-password`);
      return null;
    } catch (err) {
      // Same answer whether or not the email has an account, so the form
      // can't be used to find out who uses SimpliCare.
      if ((err as { type?: unknown })?.type === "user_not_found") return null;
      return authErrorMessage(err, "reset");
    }
  };

  // Sends a verification email to the signed-in user. The link opens the
  // landing site's /verify-email page, which completes the verification.
  const sendEmailVerification: AuthContextType["sendEmailVerification"] = async () => {
    try {
      await account.createVerification(`${AUTH_LINK_BASE}/verify-email`);
      return null;
    } catch (err) {
      return authErrorMessage(err, "verify");
    }
  };

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      isLocal: user?.kind === "local",
      isLoadingUser,
      signUp,
      signIn,
      signInWithProvider,
      useLocal,
      signOut,
      deleteAccount,
      refreshUser,
      requestPasswordReset,
      sendEmailVerification,
      updateLocalName,
    }),
    [user, isLoadingUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be inside of the AuthProvider");
  return ctx;
}
