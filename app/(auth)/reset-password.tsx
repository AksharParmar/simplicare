// Deep-link handler that completes a password reset (userId+secret -> updateRecovery).
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { account } from "../../lib/appwrite";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { Button } from "../../src/components/primitives/Button";
import { Field } from "../../src/components/primitives/Field";
import { Icon } from "../../src/components/primitives/Icon";
import { Wordmark } from "../../src/components/primitives/Wordmark";
import { color, font, track } from "../../src/theme/tokens";
import { passwordError } from "../../src/utils/password";

// Landing screen for the password-recovery deep link. The email link built by
// forgot-password redirects here as simplicare…://reset-password?userId=…&secret=…
// We complete the flow with account.updateRecovery. The secret is single-use
// and expires 1 hour after the email is sent (Appwrite default).
export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ userId?: string; secret?: string }>();
  const userId = typeof params.userId === "string" ? params.userId : "";
  const secret = typeof params.secret === "string" ? params.secret : "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const linkValid = Boolean(userId && secret);

  const onSubmit = async () => {
    setError(null);
    const pwErr = passwordError(password);
    if (pwErr) return setError(pwErr);
    if (password !== confirm) return setError("Passwords don't match.");
    setSubmitting(true);
    try {
      await account.updateRecovery(userId, secret, password);
      setDone(true);
    } catch {
      // Deliberately generic — don't leak whether the account exists or the
      // token state; expiry is the overwhelmingly common cause.
      setError("This reset link is invalid or has expired. Request a new one.");
    } finally {
      setSubmitting(false);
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
            contentContainerStyle={{ paddingHorizontal: 26, paddingTop: 24, paddingBottom: 40 }}
          >
            <Wordmark size={24} light />

            {!linkValid ? (
              <View style={{ marginTop: 30, gap: 16 }}>
                <Text style={{ fontFamily: font.serif, fontSize: 34, letterSpacing: track(34), color: "#fff" }}>
                  That link didn’t work
                </Text>
                <Text style={{ fontFamily: font.regular, fontSize: 16, color: color.whiteAlpha.a70 }}>
                  This reset link is incomplete. Open the link from your email again, or request a
                  new one.
                </Text>
                <Button onPress={() => router.replace("/(auth)/forgot-password" as never)}>
                  Request a new link
                </Button>
              </View>
            ) : done ? (
              <View style={{ marginTop: 24, gap: 18, alignItems: "flex-start" }}>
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
                  Password updated
                </Text>
                <Text style={{ fontFamily: font.regular, fontSize: 16, color: color.whiteAlpha.a72 }}>
                  You can sign in with your new password now.
                </Text>
                <View style={{ height: 8 }} />
                <Button onPress={() => router.replace("/(auth)/sign-in" as never)}>
                  Go to sign in
                </Button>
              </View>
            ) : (
              <>
                <Text style={{ fontFamily: font.serif, fontSize: 38, letterSpacing: track(38), color: "#fff", marginTop: 30 }}>
                  Choose a new password
                </Text>
                <View style={{ marginTop: 28, gap: 16 }}>
                  <Field
                    glass
                    label="New password"
                    value={password}
                    onChangeText={setPassword}
                    placeholder="8+ chars, a letter and a number"
                    secureTextEntry
                    textContentType="newPassword"
                  />
                  <Field
                    glass
                    label="Confirm new password"
                    value={confirm}
                    onChangeText={setConfirm}
                    placeholder="Repeat password"
                    secureTextEntry
                    textContentType="newPassword"
                  />
                  {error ? (
                    <Text style={{ fontFamily: font.regular, fontSize: 13, color: "#FFC1B5" }}>
                      {error}
                    </Text>
                  ) : null}
                  <Button onPress={onSubmit} loading={submitting}>
                    Set new password
                  </Button>
                </View>
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ForestBackground>
  );
}
