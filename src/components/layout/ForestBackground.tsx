import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { useCallback } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { color } from "../../theme/tokens";

type Props = {
  children?: ReactNode;
  style?: ViewStyle;
};

// Fade-to-zero of the same hue — interpolating the alpha channel only avoids
// the dark midpoint band that `"transparent"` (rgba(0,0,0,0)) would create.
const SAGE_ON = "rgba(93,202,165,0.16)";
const SAGE_OFF = "rgba(93,202,165,0)";

// Deep forest with one still, soft light from the top. It used to carry two
// drifting colour glows on endless loops (decoration that kept the GPU busy
// on every mounted tab); the content on top is what should hold the eye.
export function ForestBackground({ children, style }: Props) {
  // Light status bar text on the dark green. Set on focus (not by mounting a
  // <StatusBar>): tab screens stay mounted, so a mounted-but-hidden AI tab
  // would otherwise keep winning over the light tabs. A transparent modal
  // over this screen sets nothing, so the style stays put under its scrim.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setStyle("light", true);
    }, [])
  );

  return (
    <View style={[styles.root, style]}>
      <LinearGradient
        colors={["#063b31", color.forest, "#022a23"]}
        locations={[0, 0.45, 1]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        pointerEvents="none"
        colors={[SAGE_ON, SAGE_OFF]}
        start={{ x: 0.3, y: 0 }}
        end={{ x: 0.6, y: 0.6 }}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.forest, overflow: "hidden" },
});
