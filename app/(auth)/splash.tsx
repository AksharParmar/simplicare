// Landing screen: Get started, sign in, or use without an account.
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { Button } from "../../src/components/primitives/Button";
import { color, font } from "../../src/theme/tokens";

// Entrance choreography: wordmark settles first, then the tagline, then the
// actions, each a beat (~100ms) behind the last.
const enter = (i: number) => FadeInDown.duration(560).delay(120 + i * 100);

export default function SplashScreen() {
  const router = useRouter();

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
          <Animated.Text
            entering={FadeInDown.duration(700).delay(80)}
            style={{
              fontFamily: font.serif,
              fontSize: 60,
              color: "#fff",
              textAlign: "center",
              includeFontPadding: false,
            }}
            numberOfLines={1}
          >
            Simpli
            <Text style={{ fontFamily: font.serifItalic, color: color.sage }}>care</Text>
            <Text style={{ color: color.sage }}>.</Text>
          </Animated.Text>
          <Animated.Text
            entering={enter(1)}
            style={{
              fontFamily: font.light,
              fontSize: 17,
              color: color.whiteAlpha.a70,
              marginTop: 12,
            }}
          >
            Your health, simplified.
          </Animated.Text>
        </View>

        <View style={{ paddingHorizontal: 26, paddingBottom: 32, gap: 14 }}>
          <Animated.View entering={enter(2)}>
            <Button variant="glass" onPress={() => router.push("/(auth)/onboarding/1" as never)}>
              Get started
            </Button>
          </Animated.View>
          <Animated.View entering={FadeIn.duration(400).delay(480)} style={{ gap: 14 }}>
            <Pressable onPress={() => router.push("/(auth)/sign-in" as never)} hitSlop={8}>
              <Text
                style={{
                  fontFamily: font.regular,
                  fontSize: 14,
                  color: color.whiteAlpha.a66,
                  textAlign: "center",
                }}
              >
                I already have an account
              </Text>
            </Pressable>
            <Pressable onPress={() => router.push("/(auth)/local-setup" as never)} hitSlop={8}>
              <Text
                style={{
                  fontFamily: font.regular,
                  fontSize: 14,
                  color: color.sage,
                  textAlign: "center",
                }}
              >
                Use without an account →
              </Text>
            </Pressable>
          </Animated.View>
        </View>
      </SafeAreaView>
    </ForestBackground>
  );
}
