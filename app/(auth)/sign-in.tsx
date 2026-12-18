// Email/password sign-in.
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
      setError("Enter your email and password.");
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
                placeholder="••••••••"
                secureTextEntry
                textContentType="password"
                autoComplete="password"
              />
              <Pressable onPress={() => router.push("/(auth)/forgot-password" as never)} hitSlop={6}>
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

              {error ? (
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 13,
                    color: "#FFC1B5",
                  }}
                >
                  {error}
                </Text>
              ) : null}

              <Button onPress={onSubmit} loading={submitting} style={{ marginTop: 6 }}>
                Sign in
              </Button>

              <View
                style={{ height: 1, backgroundColor: color.whiteAlpha.a14, marginVertical: 16 }}
              />

              <View style={{ flexDirection: "row", justifyContent: "center" }}>
                <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a70 }}>
                  New here?{" "}
                </Text>
                <Pressable onPress={() => router.replace("/(auth)/sign-up" as never)} hitSlop={6}>
                  <Text style={{ fontFamily: font.medium, fontSize: 14, color: color.sage }}>
                    Create an account
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => router.replace("/(auth)/local-setup" as never)}
                hitSlop={6}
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
