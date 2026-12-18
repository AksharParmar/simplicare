// Create a cloud account (validated email, strong password, confirm) + sends email verification.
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
import { passwordError } from "../../src/utils/password";

// Basic RFC-ish email shape check — catches typos/junk without being strict.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp, sendEmailVerification } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = (msg: string) => {
    haptic.error();
    setError(msg);
  };

  const onSubmit = async () => {
    setError(null);
    const e = email.trim();
    if (!name.trim()) return fail("Please enter your name.");
    if (!EMAIL_RE.test(e)) return fail("Please enter a valid email address.");
    const pwErr = passwordError(password);
    if (pwErr) return fail(pwErr);
    if (password !== confirm) return fail("Passwords don't match.");

    setSubmitting(true);
    const res = await signUp({ email: e, password, name });
    if (res.error) {
      setSubmitting(false);
      fail(res.error);
      return;
    }

    // Fire off a verification email (non-blocking — sign-up already succeeded,
    // and the verify gate on the AI screens can resend it).
    const verifyErr = await sendEmailVerification();
    if (verifyErr) console.warn(`[sign-up] verification email not sent: ${verifyErr}`);
    setSubmitting(false);

    if (res.migration && res.migration.medsMigrated > 0) {
      router.replace(
        `/(auth)/onboarding-complete?migrated=${res.migration.medsMigrated}` as never
      );
    } else {
      router.replace("/(auth)/onboarding-complete" as never);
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
              Create your account.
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
              Takes less than a minute.
            </Animated.Text>

            <View style={{ marginTop: 30, gap: 16 }}>
              <Animated.View entering={enterUp(3)}>
                <Field
                  glass
                  label="Full name"
                  value={name}
                  onChangeText={setName}
                  placeholder="Your name"
                  autoCapitalize="words"
                  textContentType="name"
                />
              </Animated.View>
              <Animated.View entering={enterUp(4)}>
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
              <Animated.View entering={enterUp(5)}>
                <Field
                  glass
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="8+ chars, a letter and a number"
                  secureTextEntry
                  textContentType="newPassword"
                />
              </Animated.View>
              <Animated.View entering={enterUp(6)}>
                <Field
                  glass
                  label="Confirm password"
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder="Re-enter your password"
                  secureTextEntry
                  textContentType="newPassword"
                />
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

              <Animated.View entering={enterUp(7)} style={{ marginTop: 4 }}>
                <GlassPill tone="light" onPress={onSubmit} loading={submitting}>
                  Create account
                </GlassPill>
              </Animated.View>

              <Animated.View entering={enterUp(8)} style={{ gap: 10 }}>
                <OrDivider />
                <SocialAuthButtons
                  onStart={() => setError(null)}
                  onError={fail}
                  disabled={submitting}
                  onSignedIn={(res) => {
                    // Provider accounts arrive already verified, so there's no
                    // verification email to send. Brand-new accounts get the
                    // welcome screen; returning ones just land on home (NavGate).
                    if (!res.isNewAccount) return;
                    const migrated = res.migration?.medsMigrated ?? 0;
                    router.replace(
                      (migrated > 0
                        ? `/(auth)/onboarding-complete?migrated=${migrated}`
                        : "/(auth)/onboarding-complete") as never
                    );
                  }}
                />
              </Animated.View>

              <Animated.View
                entering={FadeIn.duration(400).delay(720)}
                style={{ flexDirection: "row", justifyContent: "center", marginTop: 2 }}
              >
                <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a70 }}>
                  Already have an account?{" "}
                </Text>
                <Pressable onPress={() => router.replace("/(auth)/sign-in" as never)} hitSlop={6}>
                  <Text style={{ fontFamily: font.medium, fontSize: 14, color: color.sage }}>
                    Sign in
                  </Text>
                </Pressable>
              </Animated.View>
            </View>

            <Animated.View entering={FadeIn.duration(400).delay(800)} style={{ marginTop: "auto", paddingTop: 28 }}>
              <LegalFooter consent />
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ForestBackground>
  );
}
