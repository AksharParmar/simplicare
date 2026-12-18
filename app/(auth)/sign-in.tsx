// Email/password sign-in.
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

// Basic RFC-ish email shape check — catches typos/junk without being strict.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignInScreen() {
  const router = useRouter();
  const { signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  // Fixing a field clears the message about it.
  const edited = (set: (v: string) => void) => (v: string) => {
    set(v);
    setError(null);
  };

  const onSubmit = async () => {
    if (submitting) return;
    setError(null);
    if (!email.trim() || !password) {
      (email.trim() ? passwordRef : emailRef).current?.focus();
      setError("Enter your email and password.");
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      emailRef.current?.focus();
      setError("Please enter a valid email address.");
      return;
    }
    setSubmitting(true);
    const err = await signIn(email, password);
    setSubmitting(false);
    if (err) setError(err);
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
              Welcome back.
            </Text>
            <Text
              style={{
                fontFamily: font.light,
                fontSize: 16,
                color: color.whiteAlpha.a70,
                marginTop: 10,
              }}
            >
              Sign in to continue your routine.
            </Text>

            <View style={{ marginTop: 30, gap: 16 }}>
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
                placeholder="Your password"
                secureTextEntry
                textContentType="password"
                autoComplete="password"
                inputRef={passwordRef}
                returnKeyType="go"
                onSubmitEditing={onSubmit}
              />
              <Pressable
                onPress={() => router.push("/(auth)/forgot-password" as never)}
                hitSlop={6}
                accessibilityRole="link"
              >
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 14,
                    color: color.sage,
                    textAlign: "right",
                    marginTop: -4,
                  }}
                >
                  Forgot password?
                </Text>
              </Pressable>

              <FormError glass message={error} />

              <Button onPress={onSubmit} loading={submitting}>
                Sign in
              </Button>

              <View
                style={{ height: 1, backgroundColor: color.whiteAlpha.a14, marginVertical: 16 }}
              />

              <View style={{ flexDirection: "row", justifyContent: "center" }}>
                <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a70 }}>
                  New here?{" "}
                </Text>
                <Pressable
                  onPress={() => router.replace("/(auth)/sign-up" as never)}
                  hitSlop={6}
                  accessibilityRole="link"
                >
                  <Text style={{ fontFamily: font.medium, fontSize: 14, color: color.sage }}>
                    Create an account
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => router.replace("/(auth)/local-setup" as never)}
                hitSlop={6}
                accessibilityRole="link"
                style={{ marginTop: 8 }}
              >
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
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ForestBackground>
  );
}
