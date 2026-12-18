// Create a cloud account (validated email, strong password, confirm) + sends email verification.
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth-context";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Button } from "../../src/components/primitives/Button";
import { Field, FormError } from "../../src/components/primitives/Field";
import { Wordmark } from "../../src/components/primitives/Wordmark";
import { color, font } from "../../src/theme/tokens";
import { passwordError } from "../../src/utils/password";

// Basic RFC-ish email shape check — catches typos/junk without being strict.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp, sendEmailVerification, user } = useAuth();

  // A guest upgrading to an account already told us their name ("Friend" is
  // the placeholder used when they skipped it).
  const [name, setName] = useState(() =>
    user?.kind === "local" && user.name !== "Friend" ? user.name : ""
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  // Fixing a field clears the message about it.
  const edited = (set: (v: string) => void) => (v: string) => {
    set(v);
    setError(null);
  };

  const invalid = (msg: string, field: { current: TextInputInstance | null }) => {
    field.current?.focus();
    setError(msg);
  };

  const onSubmit = async () => {
    if (submitting) return;
    setError(null);
    const e = email.trim();
    if (!name.trim()) return invalid("Please enter your name.", nameRef);
    if (!EMAIL_RE.test(e)) return invalid("Please enter a valid email address.", emailRef);
    const pwErr = passwordError(password);
    if (pwErr) return invalid(pwErr, passwordRef);
    if (password !== confirm) return invalid("Passwords don't match.", confirmRef);

    setSubmitting(true);
    const res = await signUp({ email: e, password, name });
    if (res.error) {
      setSubmitting(false);
      setError(res.error);
      return;
    }

    // Fire off a verification email (non-blocking — sign-up already succeeded,
    // and the verify gate on the AI screens can resend it).
    const verifyErr = await sendEmailVerification();
    if (verifyErr && __DEV__) console.warn(`[sign-up] verification email not sent: ${verifyErr}`);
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
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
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
                onChangeText={edited(setName)}
                placeholder="Your name"
                autoCapitalize="words"
                textContentType="name"
                autoComplete="name"
                inputRef={nameRef}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => emailRef.current?.focus()}
              />
              <Field
                glass
                label="Email address"
                value={email}
                onChangeText={edited(setEmail)}
                placeholder="you@example.com"
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
                inputRef={emailRef}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => passwordRef.current?.focus()}
              />
              <Field
                glass
                label="Password"
                value={password}
                onChangeText={edited(setPassword)}
                placeholder="8+ chars, a letter and a number"
                secureTextEntry
                textContentType="newPassword"
                autoComplete="new-password"
                inputRef={passwordRef}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => confirmRef.current?.focus()}
              />
              <Field
                glass
                label="Confirm password"
                value={confirm}
                onChangeText={edited(setConfirm)}
                placeholder="Re-enter your password"
                secureTextEntry
                textContentType="newPassword"
                autoComplete="new-password"
                inputRef={confirmRef}
                returnKeyType="go"
                onSubmitEditing={onSubmit}
              />

              <FormError glass message={error} />

              <Button onPress={onSubmit} loading={submitting}>
                Create account
              </Button>

              <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 6 }}>
                <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a70 }}>
                  Already have an account?{" "}
                </Text>
                <Pressable
                  onPress={() => router.replace("/(auth)/sign-in" as never)}
                  hitSlop={6}
                  accessibilityRole="link"
                >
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
