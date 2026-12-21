// The four primary tabs. A real tab navigator (not pushes onto the stack), so
// switching tabs keeps each screen mounted with its scroll position, never
// piles duplicate routes, and the floating bar only exists on these screens —
// detail, settings and scan screens push over it full-screen.
import { Tabs } from "expo-router";
import { FloatingTabBar } from "../../../src/components/navigation/FloatingTabBar";
import { appleSpring } from "../../../src/theme/motion";
import { color } from "../../../src/theme/tokens";

const { stiffness, damping, mass } = appleSpring(0.35, 1);
const TAB_SPRING = { stiffness, damping, mass };

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        // A cross-fade with a slight lateral shift toward the new tab, on a
        // critically damped spring (same physics as the tab bar's pill).
        animation: "shift",
        transitionSpec: { animation: "spring", config: TAB_SPRING },
        sceneStyle: { backgroundColor: color.screen },
      }}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="medications" />
      <Tabs.Screen name="ai-chat" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
