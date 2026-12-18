// Create a cloud account (validated email, strong password, confirm) + sends email verification.
import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth-context";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Button } from "../../src/components/primitives/Button";
import { Field } from "../../src/components/primitives/Field";
import { Wordmark } from "../../src/components/primitives/Wordmark";
import { color, font } from "../../src/theme/tokens";

// Basic RFC-ish email shape check — catches typos/junk without being strict.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Strong-enough password: 8+ chars with at least one letter and one number.
const isStrongPassword = (p: string) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp, sendEmailVerification } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    setError(null);
    const e = email.trim();
    if (!name.trim()) return setError("Please enter your name.");
    if (!EMAIL_RE.test(e)) return setError("Please enter a valid email address.");
    if (!isStrongPassword(password))
      return setError("Password must be at least 8 characters and include a letter and a number.");
    if (password !== confirm) return setError("Passwords don't match.");

    setSubmitting(true);
    const res = await signUp({ email: e, password, name });
    if (res.error) {
      setSubmitting(false);
      setError(res.error);
      return;
    }

    // Fire off a verification email (non-blocking — sign-up already succeeded).
    // The link opens the in-app verify-email screen to confirm.
    try {
      await sendEmailVerification(Linking.createURL("verify-email"));
    } catch {
      /* email delivery is best-effort; don't block onboarding */
    }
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
            contentContainerStyle={{ paddingHorizontal: 26, paddingTop: 12, paddingBottom: 40 }}
          >
            <NavHeader
              light
              onBack={() =>
                router.canGoBack() ? router.back() : router.replace("/(auth)/splash" as never)
              }
            />
            <Wordmark size={24} light />
            <Text
              style={{
                fontFamily: font.serif,
                fontSize: 40,
                color: "#fff",
                marginTop: 30,
                lineHeight: 41,
              }}
            >
              Create your account.
            </Text>
            <Text
              style={{
                fontFamily: font.light,
                fontSize: 16,
                color: color.whiteAlpha.a70,
                marginTop: 10,
              }}
            >
              Takes less than a minute.
            </Text>

            <View style={{ marginTop: 30, gap: 16 }}>
              <Field
                glass
                label="Full name"
                value={name}
                onChangeText={setName}
                placeholder="Your name"
                autoCapitalize="words"
                textContentType="name"
              />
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
              <Field
                glass
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="8+ chars, a letter and a number"
                secureTextEntry
                textContentType="newPassword"
              />
              <Field
                glass
                label="Confirm password"
                value={confirm}
                onChangeText={setConfirm}
                placeholder="Re-enter your password"
                secureTextEntry
                textContentType="newPassword"
              />

              {error ? (
                <Text style={{ fontFamily: font.regular, fontSize: 13, color: "#FFC1B5" }}>
                  {error}
                </Text>
              ) : null}

              <Button onPress={onSubmit} loading={submitting} style={{ marginTop: 6 }}>
                Create account
              </Button>

              <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 6 }}>
                <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a70 }}>
                  Already have an account?{" "}
                </Text>
                <Pressable onPress={() => router.replace("/(auth)/sign-in" as never)} hitSlop={6}>
                  <Text style={{ fontFamily: font.medium, fontSize: 14, color: color.sage }}>
                    Sign in
                  </Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ForestBackground>
  );
}
