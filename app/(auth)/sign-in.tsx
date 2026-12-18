// Email/password sign-in.
import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth-context";
import { LegalFooter } from "../../src/components/feature/LegalFooter";
import { OrDivider, SocialAuthButtons } from "../../src/components/feature/SocialAuthButtons";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Field } from "../../src/components/primitives/Field";
import { GlassPill } from "../../src/components/primitives/GlassPill";
import { Wordmark } from "../../src/components/primitives/Wordmark";
import { enterUp } from "../../src/theme/motion";
import { color, font } from "../../src/theme/tokens";
import { haptic } from "../../src/utils/haptics";

export default function SignInScreen() {
  const router = useRouter();
  const { signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      haptic.error();
      setError("Enter your email and password.");
      return;
    }
    setSubmitting(true);
    const err = await signIn(email, password);
    setSubmitting(false);
    if (err) {
      haptic.error();
      setError(err);
    }
  };

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 26, paddingTop: 12, paddingBottom: 24 }}
          >
            <NavHeader
              light
              onBack={() =>
                router.canGoBack() ? router.back() : router.replace("/(auth)/splash" as never)
              }
            />
            <Animated.View entering={enterUp(0)}>
              <Wordmark size={24} light />
            </Animated.View>
            <Animated.Text
              entering={enterUp(1)}
              style={{
                fontFamily: font.serif,
                fontSize: 40,
                color: "#fff",
                marginTop: 30,
                lineHeight: 41,
              }}
            >
              Welcome back.
            </Animated.Text>
            <Animated.Text
              entering={enterUp(2)}
              style={{
                fontFamily: font.light,
                fontSize: 16,
                color: color.whiteAlpha.a70,
                marginTop: 10,
              }}
            >
              Sign in to continue your routine.
            </Animated.Text>

            <View style={{ marginTop: 30, gap: 16 }}>
              <Animated.View entering={enterUp(3)}>
                <Field
                  glass
                  label="Email address"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                />
              </Animated.View>
              <Animated.View entering={enterUp(4)}>
                <Field
                  glass
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  secureTextEntry
                  textContentType="password"
                  autoComplete="password"
                />
                <Pressable
                  onPress={() => router.push("/(auth)/forgot-password" as never)}
                  hitSlop={6}
                  style={{ alignSelf: "flex-end", marginTop: 12 }}
                >
                  <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.sage }}>
                    Forgot password?
                  </Text>
                </Pressable>
              </Animated.View>

              {error ? (
                <Animated.Text
                  entering={FadeInDown.springify().damping(16)}
                  exiting={FadeOut.duration(150)}
                  style={{ fontFamily: font.regular, fontSize: 13, color: "#FFC1B5" }}
                >
                  {error}
                </Animated.Text>
              ) : null}

              <Animated.View entering={enterUp(5)} style={{ marginTop: 4, gap: 10 }}>
                <GlassPill tone="light" onPress={onSubmit} loading={submitting}>
                  Sign in
                </GlassPill>

                <OrDivider />
                {/* A successful sign-in flips `user`; NavGate then routes to home. */}
                <SocialAuthButtons onStart={() => setError(null)} onError={setError} disabled={submitting} />

                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 6 }}>
                  <View style={{ flex: 1, height: 1, backgroundColor: color.whiteAlpha.a14 }} />
                  <Text style={{ fontFamily: font.regular, fontSize: 12, color: color.whiteAlpha.a60 }}>
                    New here?
                  </Text>
                  <View style={{ flex: 1, height: 1, backgroundColor: color.whiteAlpha.a14 }} />
                </View>

                <GlassPill onPress={() => router.replace("/(auth)/sign-up" as never)}>
                  Create an account
                </GlassPill>
              </Animated.View>

              <Animated.View entering={FadeIn.duration(400).delay(600)}>
                <Pressable onPress={() => router.replace("/(auth)/local-setup" as never)} hitSlop={6}>
                  <Text
                    style={{
                      fontFamily: font.regular,
                      fontSize: 13,
                      color: color.whiteAlpha.a60,
                      textAlign: "center",
                    }}
                  >
                    or use without an account
                  </Text>
                </Pressable>
              </Animated.View>
            </View>

            <Animated.View entering={FadeIn.duration(400).delay(700)} style={{ marginTop: "auto", paddingTop: 28 }}>
              <LegalFooter />
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ForestBackground>
  );
}
