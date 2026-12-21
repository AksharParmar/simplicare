import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { Button } from "../primitives/Button";
import { Icon } from "../primitives/Icon";
import { color, font, track } from "../../theme/tokens";
import { Tappable } from "../primitives/Tappable";

type Props = {
  // The feature being gated, phrased to follow "Sign in to use ___."
  feature: string;
  description: string;
  // "dark" for the forest background (AI), "light" for the light background (scan).
  tone?: "dark" | "light";
};

// Shown when a local (guest) user opens a cloud-only feature (AI assistant,
// label scanner). Those features run through authenticated Appwrite functions,
// so a guest has no session to authorize the call. This prompts them to create
// an account or sign in instead of failing with a confusing error.
export function CloudGate({ feature, description, tone = "light" }: Props) {
  const router = useRouter();
  const dark = tone === "dark";
  const titleColor = dark ? "#fff" : color.ink;
  const subColor = dark ? "rgba(255,255,255,0.72)" : color.gray;

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 16 }}>
      <View
        style={{
          width: 76,
          height: 76,
          borderRadius: 38,
          backgroundColor: dark ? "rgba(255,255,255,0.12)" : color.pale,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="Sparkles" size={34} color={dark ? "#fff" : color.teal} />
      </View>
      <Text style={{ fontFamily: font.serif, fontSize: 28, letterSpacing: track(28), color: titleColor, textAlign: "center" }}>
        Sign in to use {feature}.
      </Text>
      <Text
        style={{
          fontFamily: font.regular,
          fontSize: 15,
          color: subColor,
          textAlign: "center",
          lineHeight: 22,
          maxWidth: 300,
        }}
      >
        {description}
      </Text>
      <View style={{ width: "100%", maxWidth: 300, marginTop: 8, gap: 6 }}>
        <Button onPress={() => router.push("/(auth)/sign-up" as never)}>Create a free account</Button>
        <Tappable
          dim
          scaleTo={1}
          onPress={() => router.push("/(auth)/sign-in" as never)}
          hitSlop={8}
          style={{ alignItems: "center", paddingVertical: 10 }}
        >
          <Text style={{ fontFamily: font.medium, fontSize: 14, color: dark ? color.sage : color.accent }}>
            I already have an account
          </Text>
        </Tappable>
      </View>
    </View>
  );
}
