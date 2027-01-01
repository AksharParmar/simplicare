import { useCallback, useInsertionEffect, useRef } from "react";

// A function that never changes but always runs the newest `fn`. For handlers
// passed to a memoised row: a new function each render would redraw every row.
// Call it from events only, not while rendering.
export function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const latest = useRef(fn);
  useInsertionEffect(() => {
    latest.current = fn;
  });
  return useCallback((...args: A) => latest.current(...args), []);
}
