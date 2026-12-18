// Transparent confirmation modal for deleting a medication.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { cancelMedReminder } from "../lib/notifications";
import { useStore } from "../lib/store";
import { AnimatedModal } from "../src/components/layout/AnimatedModal";
import { Button } from "../src/components/primitives/Button";
import { GlassCard } from "../src/components/primitives/GlassCard";
import { Icon } from "../src/components/primitives/Icon";
import { color, font } from "../src/theme/tokens";
import { haptic } from "../src/utils/haptics";

export default function DeleteMedication() {
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const router = useRouter();
  const store = useStore();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A destructive prompt should be felt as well as seen.
  useEffect(() => {
    haptic.warning();
  }, []);

  const onConfirm = async () => {
    if (!params.id) return;
    setDeleting(true);
    setError(null);
    try {
      await store.meds.remove(params.id);
      await cancelMedReminder(params.id);
      haptic.success();
      // Pop back to the existing tabs (closing any modal and pushed screens on
      // the way) rather than replacing, which could leave stale screens behind.
      router.dismissTo("/(app)/home" as never);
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
              <Button variant="dangerSolid" onPress={onConfirm} loading={deleting} haptic="medium">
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
