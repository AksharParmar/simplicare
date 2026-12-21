// Shared reader for the privacy policy and terms of service. Rendered by both
// the signed-in (app) routes and the signed-out (auth) routes, since NavGate
// keeps each group's users out of the other.
import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import Markdown from "react-native-markdown-display";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, font, track } from "../../theme/tokens";
import { LightBackground } from "../layout/LightBackground";
import { NavHeader } from "../layout/NavHeader";

const MD = {
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 23, color: color.ink },
  // The serif's tall ascenders clip at the top without an explicit lineHeight.
  heading1: { fontFamily: font.serif, fontSize: 28, lineHeight: 36, letterSpacing: track(28), color: color.ink, marginBottom: 8, marginTop: 8 },
  heading2: { fontFamily: font.medium, fontSize: 18, color: color.ink, marginTop: 22, marginBottom: 6 },
  paragraph: { marginTop: 0, marginBottom: 12, color: color.ink },
  strong: { fontFamily: font.medium, color: color.ink },
  bullet_list: { marginBottom: 8 },
  list_item: { marginVertical: 4, color: color.ink },
  link: { color: color.accent },
};

// The documents open with their own "# Title" (they double as the hostable
// copies); the nav header already shows it, so drop the repeat.
const withoutTitle = (md: string) => md.replace(/^\s*# [^\n]*\n+/, "");

export function LegalDocument({ title, markdown }: { title: string; markdown: string }) {
  const router = useRouter();
  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
          <NavHeader title={title} onBack={() => router.back()} />
        </View>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 60 }}
          showsVerticalScrollIndicator={false}
        >
          <Markdown style={MD}>{withoutTitle(markdown)}</Markdown>
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}
