// Camera to scan a prescription label (cloud-only; gated for guests).
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../../lib/auth-context";
import { CloudGate } from "../../../src/components/feature/CloudGate";
import { VerifyEmailGate } from "../../../src/components/feature/VerifyEmailGate";
import { LightBackground } from "../../../src/components/layout/LightBackground";
import { NavHeader } from "../../../src/components/layout/NavHeader";
import { Button } from "../../../src/components/primitives/Button";
import { Icon } from "../../../src/components/primitives/Icon";
import { Pill } from "../../../src/components/primitives/Pill";
import { color, font } from "../../../src/theme/tokens";

const CORNER_SIZE = 32;
const CORNER_BORDER = 3;

function Corner({ pos }: { pos: "tl" | "tr" | "bl" | "br" }) {
  const base: Record<string, number | string | undefined> = {
    position: "absolute",
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    borderColor: color.teal,
  };
  if (pos === "tl") {
    base.top = 0;
    base.left = 0;
    base.borderTopWidth = CORNER_BORDER;
    base.borderLeftWidth = CORNER_BORDER;
    base.borderTopLeftRadius = 12;
  }
  if (pos === "tr") {
    base.top = 0;
    base.right = 0;
    base.borderTopWidth = CORNER_BORDER;
    base.borderRightWidth = CORNER_BORDER;
    base.borderTopRightRadius = 12;
  }
  if (pos === "bl") {
    base.bottom = 0;
    base.left = 0;
    base.borderBottomWidth = CORNER_BORDER;
    base.borderLeftWidth = CORNER_BORDER;
    base.borderBottomLeftRadius = 12;
  }
  if (pos === "br") {
    base.bottom = 0;
    base.right = 0;
    base.borderBottomWidth = CORNER_BORDER;
    base.borderRightWidth = CORNER_BORDER;
    base.borderBottomRightRadius = 12;
  }
  return <View style={base as never} />;
}

export default function ScanScreen() {
  const router = useRouter();
  const { user, isLocal } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [capturing, setCapturing] = useState(false);

  const onCapture = async () => {
    if (!cameraRef.current || capturing) return;
    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.75,
        skipProcessing: false,
      });
      if (photo?.uri) {
        router.push(`/(app)/scan/result?uri=${encodeURIComponent(photo.uri)}` as never);
      }
    } finally {
      setCapturing(false);
    }
  };

  const onUpload = async () => {
    // System photo picker — no library permission needed.
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    router.push(`/(app)/scan/result?uri=${encodeURIComponent(res.assets[0].uri)}` as never);
  };

  // Guest users have no session to authorize the (authenticated) scan call —
  // prompt them to sign in before we even ask for camera permission.
  if (isLocal) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
            <NavHeader title="Scan a label" onBack={() => router.back()} />
          </View>
          <CloudGate
            tone="light"
            feature="the scanner"
            description="Label scanning is a cloud feature. Create a free account to snap a prescription label and auto-fill the medication."
          />
        </SafeAreaView>
      </LightBackground>
    );
  }

  // Signed in but unverified — the scan function rejects these accounts.
  if (user?.kind === "cloud" && !user.emailVerified) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
            <NavHeader title="Scan a label" onBack={() => router.back()} />
          </View>
          <VerifyEmailGate tone="light" feature="the scanner" />
        </SafeAreaView>
      </LightBackground>
    );
  }

  // No permission yet — show the request screen.
  if (!permission) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1 }} />
      </LightBackground>
    );
  }

  if (!permission.granted) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
            <NavHeader title="Scan a label" onBack={() => router.back()} />
          </View>
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 24,
              gap: 16,
            }}
          >
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: 36,
                backgroundColor: color.pale,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="Camera" size={32} color={color.teal} />
            </View>
            <Text style={{ fontFamily: font.serif, fontSize: 28, color: color.ink, textAlign: "center" }}>
              Camera permission needed.
            </Text>
            <Text
              style={{
                fontFamily: font.regular,
                fontSize: 15,
                color: color.gray,
                textAlign: "center",
                lineHeight: 22,
                maxWidth: 300,
              }}
            >
              Allow camera access so you can scan a prescription label and add the medication.
            </Text>
            <View style={{ width: "100%", maxWidth: 280, marginTop: 12 }}>
              <Button onPress={requestPermission}>Allow camera</Button>
            </View>
          </View>
        </SafeAreaView>
      </LightBackground>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />

      {/* Top bar */}
      <SafeAreaView edges={["top"]} style={styles.topBar}>
        <View style={{ paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable onPress={() => router.back()} hitSlop={8} style={styles.iconButton}>
            <Icon name="X" size={22} color="#fff" />
          </Pressable>
          <Pill tone="glass">Scan label</Pill>
          <View style={{ width: 38 }} />
        </View>
      </SafeAreaView>

      {/* Center viewfinder */}
      <View pointerEvents="none" style={styles.viewfinderWrap}>
        <View style={styles.viewfinder}>
          <Corner pos="tl" />
          <Corner pos="tr" />
          <Corner pos="bl" />
          <Corner pos="br" />
        </View>
        <Text style={styles.hint}>Line up the prescription label inside the frame</Text>
      </View>

      {/* Bottom controls */}
      <SafeAreaView edges={["bottom"]} style={styles.bottomBar}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingHorizontal: 32 }}>
          <Pressable onPress={onUpload} hitSlop={8} style={styles.iconButton}>
            <Icon name="Camera" size={22} color="#fff" />
            <Text style={styles.smallLabel}>Upload</Text>
          </Pressable>

          <Pressable
            onPress={onCapture}
            disabled={capturing}
            style={({ pressed }) => [
              styles.captureBtn,
              { transform: [{ scale: pressed ? 0.94 : 1 }] },
            ]}
          >
            <View style={styles.captureInner} />
          </Pressable>

          <View style={{ width: 44 }} />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 4,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  viewfinderWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  viewfinder: {
    width: 280,
    height: 200,
    position: "relative",
  },
  hint: {
    marginTop: 24,
    fontFamily: font.regular,
    fontSize: 13,
    color: "rgba(255,255,255,0.8)",
    textAlign: "center",
    paddingHorizontal: 24,
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: 100,
  },
  captureBtn: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 4,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  captureInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#fff",
  },
  smallLabel: {
    fontFamily: font.medium,
    fontSize: 10,
    color: "#fff",
    marginTop: 2,
  },
});
