// Transparent confirmation modal for deleting a medication.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { cancelMedReminder } from "../lib/notifications";
import { useStore } from "../lib/store";
import { Button } from "../src/components/primitives/Button";
import { GlassCard } from "../src/components/primitives/GlassCard";
import { Icon } from "../src/components/primitives/Icon";
import { color, font } from "../src/theme/tokens";

export default function DeleteMedication() {
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const router = useRouter();
  const store = useStore();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onConfirm = async () => {
    if (!params.id) return;
    setDeleting(true);
    setError(null);
    try {
      await store.meds.remove(params.id);
      await cancelMedReminder(params.id);
      router.dismissAll();
      router.replace("/(app)/home" as never);
    } catch (e) {
      const msg = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Failed to delete.";
      setError(msg);
      setDeleting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: "rgba(4,52,44,0.4)" }}>
      <Pressable onPress={() => router.back()} style={{ flex: 1 }} />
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
            <Text
              style={{
                fontFamily: font.regular,
                fontSize: 13,
                color: color.danger,
                marginTop: 12,
              }}
            >
              {error}
            </Text>
          ) : null}
          <View style={{ width: "100%", marginTop: 22, gap: 10 }}>
            <Button variant="dangerSolid" onPress={onConfirm} loading={deleting}>
              Remove medication
            </Button>
            <Button variant="ghost" onPress={() => router.back()}>
              Keep it
            </Button>
          </View>
        </GlassCard>
      </View>
      <Pressable onPress={() => router.back()} style={{ flex: 1 }} />
    </View>
  );
}
