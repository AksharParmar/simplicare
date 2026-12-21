import { useState } from "react";
import { Text, View } from "react-native";
import { useAuth } from "../../../lib/auth-context";
import { Button } from "../primitives/Button";
import { Icon } from "../primitives/Icon";
import { color, font, track } from "../../theme/tokens";
import { Tappable } from "../primitives/Tappable";

type Props = {
  // The feature being gated, phrased to follow "Verify your email to use ___."
  feature: string;
  // "dark" for the forest background (AI), "light" for the light background (scan).
  tone?: "dark" | "light";
};

// Shown to signed-in users whose email isn't verified yet when they open an AI
// feature. The server rejects unverified accounts (it stops throwaway sign-ups
// from each claiming a fresh AI budget); this explains why and lets them resend
// the link or re-check after tapping it.
export function VerifyEmailGate({ feature, tone = "light" }: Props) {
  const { user, sendEmailVerification, refreshUser } = useAuth();
  const [busy, setBusy] = useState<"send" | "check" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const dark = tone === "dark";
  const titleColor = dark ? "#fff" : color.ink;
  const subColor = dark ? "rgba(255,255,255,0.72)" : color.gray;
  const email = user?.kind === "cloud" ? user.email : "your email";

  const resend = async () => {
    setBusy("send");
    const err = await sendEmailVerification();
    setBusy(null);
    setNote(err ? "Couldn't send the email. Try again in a minute." : `Sent. Check ${email}.`);
  };

  const recheck = async () => {
    setBusy("check");
    await refreshUser();
    setBusy(null);
    setNote("Still not verified. Tap the link in the email, then try again.");
  };

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 16 }}>
      <View
        style={{
          width: 76,
          height: 76,
          borderRadius: 38,
          backgroundColor: dark ? "rgba(255,255,255,0.12)" : color.pale,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="Mail" size={34} color={dark ? "#fff" : color.teal} />
      </View>
      <Text style={{ fontFamily: font.serif, fontSize: 28, letterSpacing: track(28), color: titleColor, textAlign: "center" }}>
        Verify your email to use {feature}.
      </Text>
      <Text
        style={{
          fontFamily: font.regular,
          fontSize: 15,
          color: subColor,
          textAlign: "center",
          lineHeight: 22,
          maxWidth: 300,
        }}
      >
        We sent a link to {email}. Tap it, then come back here.
      </Text>
      <View style={{ width: "100%", maxWidth: 300, marginTop: 8, gap: 6 }}>
        <Button onPress={recheck} loading={busy === "check"}>
          I&apos;ve verified
        </Button>
        <Tappable
          dim
          scaleTo={1}
          onPress={resend}
          disabled={busy !== null}
          hitSlop={8}
          style={{ alignItems: "center", paddingVertical: 10 }}
        >
          <Text style={{ fontFamily: font.medium, fontSize: 14, color: dark ? color.sage : color.teal }}>
            {busy === "send" ? "Sending…" : "Resend the email"}
          </Text>
        </Tappable>
        {note ? (
          <Text style={{ fontFamily: font.regular, fontSize: 13, color: subColor, textAlign: "center" }}>
            {note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
