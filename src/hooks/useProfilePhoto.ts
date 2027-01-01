import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useAuth } from "../../lib/auth-context";
import { loadProfilePhoto, setProfilePhoto } from "../../lib/photo-service";

// One photo shared by every screen that shows it (Home header, You page), so a
// change on one shows up on the others straight away instead of on next focus.
type Shared = { userId: string | null; uri: string | null };
let shared: Shared = { userId: null, uri: null };
const listeners = new Set<() => void>();
// Bumped by every load and every finished save. A load publishes only if it is
// still the newest, so a slow one can't bring back a replaced photo or the
// previous account's.
let version = 0;
// The account that loaded last. A save that finishes after an account switch
// must not touch the new account's photo.
let activeId: string | null = null;

function publish(next: Shared) {
  if (next.userId === shared.userId && next.uri === shared.uri) return;
  shared = next;
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

const current = () => shared;

export function useProfilePhoto() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const latest = useSyncExternalStore(subscribe, current, current);
  // Someone else's photo (or none loaded yet) reads as no photo.
  const loaded = userId !== null && latest.userId === userId;
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) return;
    activeId = user.id;
    const mine = ++version;
    // A failed check isn't "no photo": keep what this account already shows.
    const uri = await loadProfilePhoto(user).catch(() =>
      shared.userId === user.id ? shared.uri : null
    );
    if (mine === version) publish({ userId: user.id, uri });
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const save = useCallback(
    async (next: string | null) => {
      if (!user) return;
      setSaving(true);
      try {
        const uri = await setProfilePhoto(user, next);
        if (activeId !== user.id) return;
        version++;
        publish({ userId: user.id, uri });
      } finally {
        setSaving(false);
      }
    },
    [user]
  );

  return {
    uri: loaded ? latest.uri : null,
    loading: userId !== null && !loaded,
    saving,
    save,
    refresh,
  };
}
