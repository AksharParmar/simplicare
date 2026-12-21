// Deep-link handler that confirms email verification (userId+secret -> updateVerification).
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { account } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { Button } from "../../src/components/primitives/Button";
import { Icon } from "../../src/components/primitives/Icon";
import { Wordmark } from "../../src/components/primitives/Wordmark";
import { color, font, track } from "../../src/theme/tokens";

// Landing screen for the email-verification deep link. The email sent at sign-up
// redirects here as simplicare…://verify-email?userId=…&secret=… — we complete
// it with account.updateVerification, then send the user into the app.
export default function VerifyEmailScreen() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const params = useLocalSearchParams<{ userId?: string; secret?: string }>();
  const userId = typeof params.userId === "string" ? params.userId : "";
  const secret = typeof params.secret === "string" ? params.secret : "";

  const [state, setState] = useState<"working" | "done" | "error">("working");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!userId || !secret) {
        if (!cancelled) setState("error");
        return;
      }
      try {
        await account.updateVerification(userId, secret);
        await refreshUser().catch(() => {});
        if (!cancelled) setState("done");
      } catch {
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, secret, refreshUser]);

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={{ flex: 1, paddingHorizontal: 26, paddingTop: 24 }}>
          <Wordmark size={24} light />
          <View style={{ flex: 1, justifyContent: "center", alignItems: "flex-start", gap: 18 }}>
            {state === "working" ? (
              <>
                <ActivityIndicator color={color.sage} />
                <Text style={{ fontFamily: font.regular, fontSize: 16, color: color.whiteAlpha.a72 }}>
                  Verifying your email…
                </Text>
              </>
            ) : state === "done" ? (
              <>
                <View
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 32,
                    backgroundColor: color.teal,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon name="Check" size={32} color="#fff" strokeWidth={2.4} />
                </View>
                <Text style={{ fontFamily: font.serif, fontSize: 34, letterSpacing: track(34), color: "#fff" }}>
                  Email verified
                </Text>
                <Text style={{ fontFamily: font.regular, fontSize: 16, color: color.whiteAlpha.a72 }}>
                  Thanks — your email address is confirmed.
                </Text>
                <View style={{ height: 8 }} />
                <Button onPress={() => router.replace("/(app)/home" as never)}>Continue</Button>
              </>
            ) : (
              <>
                <Text style={{ fontFamily: font.serif, fontSize: 34, letterSpacing: track(34), color: "#fff" }}>
                  That link didn’t work
                </Text>
                <Text style={{ fontFamily: font.regular, fontSize: 16, color: color.whiteAlpha.a72 }}>
                  This verification link is invalid or has expired. You can request a new one from
                  Account &amp; security.
                </Text>
                <View style={{ height: 8 }} />
                <Button onPress={() => router.replace("/(app)/home" as never)}>Go to the app</Button>
              </>
            )}
          </View>
        </View>
      </SafeAreaView>
    </ForestBackground>
  );
}
