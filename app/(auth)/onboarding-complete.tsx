// Post-sign-up confirmation screen -> Home.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { requestPermissions } from "../../lib/notifications";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { Button } from "../../src/components/primitives/Button";
import { Pill } from "../../src/components/primitives/Pill";
import { color, font } from "../../src/theme/tokens";

export default function OnboardingComplete() {
  const router = useRouter();
  const params = useLocalSearchParams<{ migrated?: string }>();
  const migrated = Number(params.migrated ?? "0");
  const [continuing, setContinuing] = useState(false);

  const onContinue = async () => {
    setContinuing(true);
    try {
      // Best moment to ask for notifications — the user just opted into the app.
      await requestPermissions();
    } finally {
      setContinuing(false);
      router.replace("/(app)/home" as never);
    }
  };

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={{ flex: 1, paddingHorizontal: 26, paddingBottom: 32, justifyContent: "space-between" }}>
          <View style={{ flex: 1, justifyContent: "center" }}>
            <Text
              style={{
                fontFamily: font.serif,
                fontSize: 48,
                color: "#fff",
                lineHeight: 52,
              }}
            >
              You&apos;re all{"\n"}
              <Text style={{ fontFamily: font.serifItalic, color: color.sage }}>set</Text>.
            </Text>
            <Text
              style={{
                fontFamily: font.light,
                fontSize: 17,
                color: color.whiteAlpha.a72,
                marginTop: 14,
              }}
            >
              Let&apos;s add your first medication.
            </Text>

            {migrated > 0 ? (
              <View style={{ marginTop: 22, alignSelf: "flex-start" }}>
                <Pill tone="glass">
                  Brought {migrated} medication{migrated === 1 ? "" : "s"} with you
                </Pill>
              </View>
            ) : null}
          </View>
          <Button onPress={onContinue} loading={continuing}>
            Go to my medications
          </Button>
        </View>
      </SafeAreaView>
    </ForestBackground>
  );
}
