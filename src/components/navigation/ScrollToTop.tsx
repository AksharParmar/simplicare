import { useScrollToTop } from "expo-router";

// Scrolls `target` back to the top when its tab is tapped again. useScrollToTop
// reads the tab navigator's state, which changes on every tab switch and
// redraws whatever calls it, so it lives in this empty component instead of in
// the screen.
export function ScrollToTop({ target }: { target: Parameters<typeof useScrollToTop>[0] }) {
  useScrollToTop(target);
  return null;
}
