import { createContext, useContext, useMemo } from "react";
import { useAuth } from "../auth-context";
import { createCloudStore } from "./cloud";
import { createLocalStore } from "./local";
import type { Store } from "./types";

const StoreContext = createContext<Store | null>(null);

// Returned when the store is read mid-sign-out — for the one render tick
// between `setUser(null)` and the nav gate swapping routes. Reads return
// empty so screens render quietly; writes throw because any write attempt
// in this state is a real bug to surface.
const NO_USER_STORE: Store = {
  kind: "local",
  meds: {
    list: async () => [],
    get: async () => {
      throw new Error("Not signed in.");
    },
    create: async () => {
      throw new Error("Not signed in.");
    },
    update: async () => {
      throw new Error("Not signed in.");
    },
    remove: async () => {
      throw new Error("Not signed in.");
    },
  },
  adherence: {
    listForDate: async () => [],
    listForWindow: async () => [],
    setTaken: async () => {
      throw new Error("Not signed in.");
    },
  },
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const value = useMemo<Store | null>(() => {
    if (!user) return null;
    return user.kind === "cloud" ? createCloudStore(user.id) : createLocalStore();
  }, [user?.kind, user?.id]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  return useContext(StoreContext) ?? NO_USER_STORE;
}

export function useMaybeStore(): Store | null {
  return useContext(StoreContext);
}

export * from "./types";
