// "Continue with Google / Apple" for the signed-out screens. Runs Appwrite's
// OAuth2 flow through useAuth().signInWithProvider and reports back to the
// screen, which decides where to go next (sign-up shows the welcome screen).
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { useAuth, type SocialProvider, type SocialSignInResult } from "../../../lib/auth-context";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { GlassPill } from "../primitives/GlassPill";

type Props = {
  // Called after a successful sign-in (not on cancel or error).
  onSignedIn?: (result: SocialSignInResult) => void;
  onError?: (message: string) => void;
  // Clears any error the screen is showing when a new attempt starts.
  onStart?: () => void;
  disabled?: boolean;
};

// Flip once Sign in with Apple is configured in Appwrite (the flow is already
// implemented in auth-context). Before an iOS release this must be on: the
// App Store requires it wherever Google sign-in is offered.
const APPLE_ENABLED = false;

export function SocialAuthButtons({ onSignedIn, onError, onStart, disabled }: Props) {
  const { signInWithProvider } = useAuth();
  const [busy, setBusy] = useState<SocialProvider | null>(null);

  // The OAuth hand-off returns to the app through a custom-scheme redirect,
  // which a browser tab can't do.
  if (Platform.OS === "web") return null;

  const run = async (provider: SocialProvider) => {
    onStart?.();
    setBusy(provider);
    const res = await signInWithProvider(provider);
    setBusy(null);
    if (res.cancelled) return;
    if (res.error) {
      haptic.error();
      onError?.(res.error);
      return;
    }
    onSignedIn?.(res);
  };

  return (
    <View style={{ gap: 10 }}>
      <GlassPill
        leftIcon={<Ionicons name="logo-google" size={18} color="#FFFFFF" />}
        onPress={() => run("google")}
        loading={busy === "google"}
        disabled={disabled || busy !== null}
      >
        Continue with Google
      </GlassPill>
      {/* Hidden until Sign in with Apple is configured: a disabled
          "Coming soon" control is noise on the screen that matters most. */}
      {APPLE_ENABLED ? (
        <GlassPill
          leftIcon={<Ionicons name="logo-apple" size={19} color="#FFFFFF" />}
          onPress={() => run("apple")}
          loading={busy === "apple"}
          disabled={disabled || busy !== null}
        >
          Continue with Apple
        </GlassPill>
      ) : null}
    </View>
  );
}

// Thin "or" rule between the social buttons and the email form.
export function OrDivider({ label = "or" }: { label?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 2 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: color.whiteAlpha.a14 }} />
      <Text style={{ fontFamily: font.regular, fontSize: 12, color: color.whiteAlpha.a60 }}>{label}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: color.whiteAlpha.a14 }} />
    </View>
  );
}
