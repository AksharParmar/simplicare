// Tracks iOS Settings › Accessibility › Display & Text Size › Reduce
// Transparency. When on, glass surfaces drop their blur and go near-solid so
// text over them stays legible. Always false on Android (no such setting, and
// our Android glass is already near-opaque).
import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";

export function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let live = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((v) => {
        if (live) setReduced(v);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceTransparencyChanged", setReduced);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduced;
}
