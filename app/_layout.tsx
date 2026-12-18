// Root layout: providers, fonts, notification setup, and NavGate (session-based routing).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../lib/auth-context";
import { configureNotificationHandler, ensureAndroidChannel, scheduleBetaNotice } from "../lib/notifications";
import { StoreProvider } from "../lib/store";
import { useAppFonts } from "../src/theme/fonts";
import { color } from "../src/theme/tokens";

SplashScreen.preventAutoHideAsync().catch(() => {});
configureNotificationHandler();
ensureAndroidChannel();

const queryClient = new QueryClient();

function NavGate() {
  const { user, isLoadingUser } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoadingUser) return;
    const inAuth = segments[0] === "(auth)";
    // Screens a signed-in user is still allowed to see inside (auth):
    // the recovery deep link, and the post-signup confirmation.
    const authExempt =
      inAuth &&
      (segments[1] === "reset-password" ||
        segments[1] === "onboarding-complete" ||
        segments[1] === "verify-email");
    if (!user && !inAuth) {
      router.replace("/(auth)/splash" as never);
    } else if (user?.kind === "cloud" && inAuth && !authExempt) {
      // Only bounce fully signed-in (cloud) users out of the auth flow. A LOCAL
      // (guest) user must be able to reach sign-up/sign-in to upgrade to cloud.
      router.replace("/(app)/home" as never);
    }
  }, [user, isLoadingUser, segments, router]);

  if (isLoadingUser) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.screen }}>
        <ActivityIndicator color={color.teal} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.screen } }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(app)" />
      <Stack.Screen
        name="quick-add"
        options={{ presentation: "transparentModal", animation: "fade" }}
      />
      <Stack.Screen
        name="delete-medication"
        options={{ presentation: "transparentModal", animation: "fade" }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useAppFonts();

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  // Ensure the weekly "still in beta" notice is scheduled (idempotent; no-op
  // until the user has granted notification permission).
  useEffect(() => {
    scheduleBetaNotice();
  }, []);

  if (!fontsLoaded) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <AuthProvider>
            <StoreProvider>
              <NavGate />
              <StatusBar style="auto" />
            </StoreProvider>
          </AuthProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}
