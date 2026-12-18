// Entry point — redirects to Home (signed in) or the splash/auth flow.
import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useAuth } from "../lib/auth-context";
import { color } from "../src/theme/tokens";

export default function Index() {
  const { user, isLoadingUser } = useAuth();
  if (isLoadingUser) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.screen }}>
        <ActivityIndicator color={color.teal} />
      </View>
    );
  }
  return <Redirect href={(user ? "/(app)/home" : "/(auth)/splash") as never} />;
}
