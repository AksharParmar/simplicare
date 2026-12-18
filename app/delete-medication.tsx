// Transparent confirmation modal for deleting a medication.
import { useLocalSearchParams, useNavigationContainerRef, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { cancelMedReminder } from "../lib/notifications";
import { useStore } from "../lib/store";
import { AnimatedModal, type CloseModal } from "../src/components/layout/AnimatedModal";
import { Button } from "../src/components/primitives/Button";
import { GlassCard } from "../src/components/primitives/GlassCard";
import { Icon } from "../src/components/primitives/Icon";
import { color, font } from "../src/theme/tokens";
import { haptic } from "../src/utils/haptics";

type NavRoute = {
  name: string;
  params?: object;
  state?: { index?: number; routes: NavRoute[] };
};

// Where to land once the med is gone. If its detail/edit screens are open
// (deleted from Edit), that's whatever sits beneath its detail screen: the
// tab it was opened from (Meds or Home), or a pushed page like Adherence.
// Null when none are open (deleted from the Meds list): just close the dialog.
function hrefBelowMedScreens(root: { routes: NavRoute[] } | undefined, medId: string): string | null {
  const app = root?.routes.find((r) => r.name === "(app)")?.state;
  if (!app) return null;
  const first = app.routes.findIndex(
    (r) => r.name.startsWith("medication/[id]") && (r.params as { id?: string } | undefined)?.id === medId
  );
  if (first < 1) return null;
  const below = app.routes[first - 1];
  if (below.name === "(tabs)") {
    const tabs = below.state;
    const tab = tabs?.routes[tabs.index ?? 0]?.name;
    return `/(app)/${tab ?? "home"}`;
  }
  // A dynamic route can't be rebuilt from its name alone; Home is a safe floor.
  return below.name.includes("[") ? "/(app)/home" : `/(app)/${below.name}`;
}

export default function DeleteMedication() {
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  const store = useStore();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A destructive prompt should be felt as well as seen.
  useEffect(() => {
    haptic.warning();
  }, []);

  const onConfirm = async (close: CloseModal) => {
    if (!params.id) return;
    setDeleting(true);
    setError(null);
    try {
      await store.meds.remove(params.id);
      await cancelMedReminder(params.id);
      haptic.success();
      // From the list: close and stay there (it reloads on focus, dropping the
      // row). From Edit: also pop the deleted med's detail/edit screens by
      // popping back (not replacing) to the screen below them.
      const below = hrefBelowMedScreens(
        navigation.getRootState() as { routes: NavRoute[] } | undefined,
        params.id
      );
      if (below) close(() => router.dismissTo(below as never));
      else close();
    } catch (e) {
      const msg = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Failed to delete.";
      haptic.error();
      setError(msg);
      setDeleting(false);
    }
  };

  return (
    <AnimatedModal variant="dialog" locked={deleting}>
      {({ close }) => (
        <View style={{ paddingHorizontal: 24 }}>
          <GlassCard
            variant="glassLight"
            style={{ padding: 26, alignItems: "center" }}
          >
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: "rgba(192,73,47,0.1)",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 16,
              }}
            >
              <Icon name="Trash2" size={26} color={color.danger} />
            </View>
            <Text
              style={{ fontFamily: font.serif, fontSize: 23, color: color.ink, textAlign: "center" }}
            >
              Remove {params.name ?? "this medication"}?
            </Text>
            <Text
              style={{
                fontFamily: font.regular,
                fontSize: 15,
                color: color.gray,
                marginTop: 8,
                textAlign: "center",
                lineHeight: 22,
              }}
            >
              This deletes the medication and its reminder history. You can&apos;t undo this.
            </Text>
            {error ? (
              <Animated.Text
                entering={FadeIn.duration(180)}
                style={{
                  fontFamily: font.regular,
                  fontSize: 13,
                  color: color.danger,
                  marginTop: 12,
                }}
              >
                {error}
              </Animated.Text>
            ) : null}
            <View style={{ width: "100%", marginTop: 22, gap: 10 }}>
              <Button
                variant="dangerSolid"
                onPress={() => onConfirm(close)}
                loading={deleting}
                haptic="medium"
              >
                Remove medication
              </Button>
              <Button variant="ghost" onPress={() => close()}>
                Keep it
              </Button>
            </View>
          </GlassCard>
        </View>
      )}
    </AnimatedModal>
  );
}
