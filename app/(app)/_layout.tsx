// Signed-in app layout: Stack + FloatingTabBar.
import { Stack } from "expo-router";
import { View } from "react-native";
import { FloatingTabBar } from "../../src/components/navigation/FloatingTabBar";

export default function AppLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false, animation: "fade" }} />
      <FloatingTabBar />
    </View>
  );
}
