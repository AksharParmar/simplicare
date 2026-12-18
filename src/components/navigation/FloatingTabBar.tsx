import { useRouter, useSegments } from "expo-router";
import { Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { color, font, shadow } from "../../theme/tokens";
import { getAddAction } from "../../utils/profile-prefs";
import { GlassCard } from "../primitives/GlassCard";
import { Icon, type IconName } from "../primitives/Icon";

type TabKey = "home" | "medications" | "ai-chat" | "profile";

type Tab = {
  key: TabKey;
  label: string;
  icon: IconName;
  path: string;
};

const TABS: Tab[] = [
  { key: "home", label: "Home", icon: "Home", path: "/(app)/home" },
  { key: "medications", label: "Meds", icon: "Pill", path: "/(app)/medications" },
  { key: "ai-chat", label: "AI", icon: "Sparkles", path: "/(app)/ai-chat" },
  { key: "profile", label: "You", icon: "User", path: "/(app)/profile" },
];

const BAR_HEIGHT = 74;
const FAB_SIZE = 66;

function segmentToTab(segments: string[]): TabKey | null {
  const last = segments.find((s) => !s.startsWith("("));
  if (!last) return null;
  if (last === "home") return "home";
  if (last === "medications" || last === "medication") return "medications";
  if (last === "ai-chat") return "ai-chat";
  if (last === "profile") return "profile";
  return null;
}

function useJelly(squish = 0.85) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const onPressIn = () => {
    scale.value = withSpring(squish, { damping: 12, stiffness: 320, mass: 0.5 });
  };
  const onPressOut = () => {
    scale.value = withSpring(1, { damping: 6, stiffness: 180, mass: 0.7 });
  };
  return { style, onPressIn, onPressOut };
}

function TabItem({
  tab,
  active,
  onPress,
}: {
  tab: Tab;
  active: boolean;
  onPress: () => void;
}) {
  const jelly = useJelly(0.82);
  const tint = active ? color.teal : color.gray;
  return (
    <Animated.View style={[{ flex: 1, alignItems: "center" }, jelly.style]}>
      <Pressable
        onPressIn={jelly.onPressIn}
        onPressOut={jelly.onPressOut}
        onPress={onPress}
        hitSlop={6}
        style={{ alignItems: "center", justifyContent: "center", paddingVertical: 6, gap: 3 }}
      >
        <Icon name={tab.icon} size={22} color={tint} strokeWidth={active ? 2.1 : 1.8} />
        <Text style={{ fontFamily: font.medium, fontSize: 10, color: tint }}>{tab.label}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function FloatingTabBar() {
  const router = useRouter();
  const segments = useSegments();
  const active = segmentToTab(segments as string[]);
  const insets = useSafeAreaInsets();

  const fab = useJelly(0.88);

  // Android is edge-to-edge, so a 3-button system nav bar (~48dp, e.g. on
  // Samsung) overlaps a fixed bottom offset — float above the inset there.
  // iOS keeps the original fixed offset.
  const bottomOffset = Platform.OS === "android" ? Math.max(24, insets.bottom + 12) : 24;

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 16,
        right: 16,
        bottom: bottomOffset,
        height: BAR_HEIGHT,
      }}
    >
      <GlassCard
        variant="glassLight"
        borderRadius={999}
        intensity={55}
        style={{
          height: BAR_HEIGHT,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 8,
        }}
      >
        <TabItem
          tab={TABS[0]}
          active={active === TABS[0].key}
          onPress={() => router.push(TABS[0].path as never)}
        />
        <TabItem
          tab={TABS[1]}
          active={active === TABS[1].key}
          onPress={() => router.push(TABS[1].path as never)}
        />
        <View style={{ width: FAB_SIZE + 6 }} />
        <TabItem
          tab={TABS[2]}
          active={active === TABS[2].key}
          onPress={() => router.push(TABS[2].path as never)}
        />
        <TabItem
          tab={TABS[3]}
          active={active === TABS[3].key}
          onPress={() => router.push(TABS[3].path as never)}
        />
      </GlassCard>

      <Animated.View
        style={[
          {
            position: "absolute",
            top: "50%",
            left: "50%",
            marginTop: -FAB_SIZE / 2,
            marginLeft: -FAB_SIZE / 2,
          },
          fab.style,
        ]}
      >
        <Pressable
          onPress={async () => {
            // Read the preference at press time so it's always current without
            // needing the tab bar (which is always mounted) to subscribe to it.
            const action = await getAddAction();
            router.push((action === "scan" ? "/(app)/scan" : "/quick-add") as never);
          }}
          onPressIn={fab.onPressIn}
          onPressOut={fab.onPressOut}
          hitSlop={6}
          style={[
            {
              width: FAB_SIZE,
              height: FAB_SIZE,
              borderRadius: FAB_SIZE / 2,
              backgroundColor: color.teal,
              borderWidth: 3,
              borderColor: color.whiteAlpha.a60,
              alignItems: "center",
              justifyContent: "center",
            },
            shadow.fab,
          ]}
        >
          <Icon name="Plus" size={30} color="#FFFFFF" strokeWidth={2.4} />
        </Pressable>
      </Animated.View>
    </View>
  );
}
