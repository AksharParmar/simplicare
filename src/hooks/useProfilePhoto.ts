import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../lib/auth-context";
import { loadProfilePhoto, setProfilePhoto } from "../../lib/photo-service";

export function useProfilePhoto() {
  const { user } = useAuth();
  const [uri, setUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setUri(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const u = await loadProfilePhoto(user);
      setUri(u);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const save = useCallback(
    async (next: string | null) => {
      if (!user) return;
      setSaving(true);
      try {
        const result = await setProfilePhoto(user, next);
        setUri(result);
      } finally {
        setSaving(false);
      }
    },
    [user]
  );

  return { uri, loading, saving, save, refresh };
}
