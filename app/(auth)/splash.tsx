// Welcome screen: a live preview of Home, the one-line promise, and a single
// "Get started". Signing in and accounts come at the end of onboarding, not
// here — a first-time visitor shouldn't have to pick a path before they know
// what the app does.
import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { HomePreview } from "../../src/components/feature/HomePreview";
import { LegalFooter } from "../../src/components/feature/LegalFooter";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { GlassPill } from "../../src/components/primitives/GlassPill";
import { Wordmark } from "../../src/components/primitives/Wordmark";
import { enterUp } from "../../src/theme/motion";
import { color, font, track } from "../../src/theme/tokens";

// Entrance choreography: wordmark, then the preview, then copy and the action,
// each a beat (~90ms) behind the last.
const enter = (i: number) => enterUp(i, 120);

export default function SplashScreen() {
  const router = useRouter();

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <Animated.View entering={enter(0)} style={{ alignItems: "center", paddingTop: 12 }}>
          <Wordmark size={30} light />
        </Animated.View>

        <Animated.View entering={enter(1)} style={{ flex: 1, paddingHorizontal: 40, paddingVertical: 22 }}>
          <HomePreview />
        </Animated.View>

        <View style={{ paddingHorizontal: 32, paddingBottom: 22 }}>
          <Animated.Text
            entering={enter(2)}
            style={{
              fontFamily: font.serif,
              fontSize: 36,
              letterSpacing: track(36),
              lineHeight: 40,
              color: "#fff",
              textAlign: "center",
            }}
          >
            Never miss a{" "}
            <Text style={{ fontFamily: font.serifItalic, color: color.sage }}>dose</Text>.
          </Animated.Text>
          <Animated.Text
            entering={enter(3)}
            style={{
              fontFamily: font.light,
              fontSize: 16,
              color: color.whiteAlpha.a70,
              textAlign: "center",
              marginTop: 10,
              marginBottom: 26,
            }}
          >
            Gentle reminders for every medication,{"\n"}kept private on your phone.
          </Animated.Text>
          <Animated.View entering={enter(4)} style={{ paddingHorizontal: 8 }}>
            <GlassPill tone="light" shimmer onPress={() => router.push("/(auth)/onboarding/1" as never)}>
              Get started
            </GlassPill>
          </Animated.View>
          <Animated.View entering={FadeIn.duration(400).delay(640)}>
            <LegalFooter style={{ marginTop: 16 }} />
          </Animated.View>
        </View>
      </SafeAreaView>
    </ForestBackground>
  );
}
