// Landing screen: Get started, sign in, or use without an account.
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { Button } from "../../src/components/primitives/Button";
import { color, font } from "../../src/theme/tokens";

export default function SplashScreen() {
  const router = useRouter();

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
          <Text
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
          </Text>
          <Text
            style={{
              fontFamily: font.light,
              fontSize: 17,
              color: color.whiteAlpha.a70,
              marginTop: 12,
            }}
          >
            Your health, simplified.
          </Text>
        </View>

        <View style={{ paddingHorizontal: 26, paddingBottom: 32, gap: 14 }}>
          <Button variant="glass" onPress={() => router.push("/(auth)/onboarding/1" as never)}>
            Get started
          </Button>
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
        </View>
      </SafeAreaView>
    </ForestBackground>
  );
}
