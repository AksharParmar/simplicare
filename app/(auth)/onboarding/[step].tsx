// 3-slide intro; the final slide requests notification permission.
import { useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { requestPermissions } from "../../../lib/notifications";
import { ForestBackground } from "../../../src/components/layout/ForestBackground";
import { Button } from "../../../src/components/primitives/Button";
import { GlassCard } from "../../../src/components/primitives/GlassCard";
import { Icon, type IconName } from "../../../src/components/primitives/Icon";
import { Pill } from "../../../src/components/primitives/Pill";
import { color, font } from "../../../src/theme/tokens";

function Dots({ active, total = 3 }: { active: number; total?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 7, justifyContent: "center" }}>
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          style={{
            width: i + 1 === active ? 22 : 7,
            height: 7,
            borderRadius: 999,
            backgroundColor: i + 1 === active ? color.sage : color.whiteAlpha.a30,
          }}
        />
      ))}
    </View>
  );
}

const STEPS: Array<{ icon: IconName; title: string; desc: string }> = [
  { icon: "Plus", title: "Add your medications", desc: "Name, dose and time — once." },
  { icon: "Bell", title: "Get gentle reminders", desc: "We nudge you when it's time." },
  { icon: "Check", title: "Check them off", desc: "Tap to mark each dose taken." },
];

export default function OnboardingScreen() {
  const params = useLocalSearchParams<{ step: string }>();
  const router = useRouter();
  const slide = Math.max(1, Math.min(3, Number(params.step ?? "1")));

  const goNext = () => {
    if (slide < 3) router.push(`/(auth)/onboarding/${slide + 1}` as never);
    else router.replace("/(auth)/sign-up" as never);
  };

  // Slide 3's primary button: actually fire the OS notification-permission
  // prompt (iOS + Android 13+) before continuing. "Not now" just skips it.
  const onAllowNotifications = async () => {
    try {
      await requestPermissions();
    } catch {
      /* denied or unavailable — continue regardless */
    }
    goNext();
  };

  const goBack = () => {
    if (slide > 1) {
      if (router.canGoBack()) router.back();
      else router.replace(`/(auth)/onboarding/${slide - 1}` as never);
    } else {
      if (router.canGoBack()) router.back();
      else router.replace("/(auth)/splash" as never);
    }
  };

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={{ flex: 1, paddingHorizontal: 26, paddingTop: 12, paddingBottom: 32 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              minHeight: 32,
            }}
          >
            <Pressable onPress={goBack} hitSlop={8} style={{ marginLeft: -6 }}>
              <Icon name="ChevronLeft" size={26} color="#FFFFFF" />
            </Pressable>
            <Pressable onPress={() => router.replace("/(auth)/sign-up" as never)} hitSlop={8}>
              <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a60 }}>
                Skip
              </Text>
            </Pressable>
          </View>

          <View style={{ flex: 1, justifyContent: "center", gap: 26 }}>
            {slide === 1 ? (
              <>
                <GlassCard
                  variant="glass"
                  style={{ padding: 30, alignItems: "center", gap: 18 }}
                >
                  <View
                    style={{
                      width: 96,
                      height: 96,
                      borderRadius: 26,
                      backgroundColor: color.whiteAlpha.a14,
                      borderWidth: 1,
                      borderColor: color.whiteAlpha.a25,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon name="Pill" size={48} color="#fff" strokeWidth={1.6} />
                  </View>
                  <Pill tone="glass">Today · 4 doses</Pill>
                </GlassCard>
                <View>
                  <Text style={{ fontFamily: font.serif, fontSize: 34, color: "#fff", lineHeight: 38 }}>
                    Your medications,{"\n"}
                    <Text style={{ fontFamily: font.serifItalic, color: color.sage }}>organized</Text>.
                  </Text>
                  <Text
                    style={{
                      fontFamily: font.light,
                      fontSize: 16,
                      color: color.whiteAlpha.a72,
                      marginTop: 12,
                    }}
                  >
                    Every dose, every day — in one calm place.
                  </Text>
                </View>
              </>
            ) : null}

            {slide === 2 ? (
              <>
                <Text style={{ fontFamily: font.serif, fontSize: 34, color: "#fff" }}>How it works.</Text>
                <View style={{ gap: 14 }}>
                  {STEPS.map((s) => (
                    <GlassCard
                      key={s.title}
                      variant="glass"
                      style={{ padding: 18, flexDirection: "row", alignItems: "center", gap: 14 }}
                    >
                      <View
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 13,
                          backgroundColor: color.teal,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Icon name={s.icon} size={22} color="#fff" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: font.medium, fontSize: 16, color: "#fff" }}>
                          {s.title}
                        </Text>
                        <Text
                          style={{
                            fontFamily: font.regular,
                            fontSize: 13,
                            color: color.whiteAlpha.a66,
                          }}
                        >
                          {s.desc}
                        </Text>
                      </View>
                    </GlassCard>
                  ))}
                </View>
              </>
            ) : null}

            {slide === 3 ? (
              <GlassCard
                variant="glass"
                style={{ padding: 30, alignItems: "center", gap: 16 }}
              >
                <View
                  style={{
                    width: 84,
                    height: 84,
                    borderRadius: 42,
                    backgroundColor: color.whiteAlpha.a14,
                    borderWidth: 1,
                    borderColor: color.whiteAlpha.a25,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon name="Bell" size={40} color="#fff" strokeWidth={1.6} />
                </View>
                <Text style={{ fontFamily: font.serif, fontSize: 28, color: "#fff" }}>
                  Stay on schedule.
                </Text>
                <Text
                  style={{
                    fontFamily: font.light,
                    fontSize: 15,
                    color: color.whiteAlpha.a72,
                    textAlign: "center",
                  }}
                >
                  Allow notifications so we can remind you the moment a dose is due.
                </Text>
              </GlassCard>
            ) : null}
          </View>

          <View style={{ gap: 18 }}>
            <Dots active={slide} />
            {slide < 3 ? (
              <Button onPress={goNext}>Continue</Button>
            ) : (
              <View style={{ gap: 12 }}>
                <Button onPress={onAllowNotifications}>Allow notifications</Button>
                <Pressable onPress={goNext} hitSlop={8}>
                  <Text
                    style={{
                      fontFamily: font.regular,
                      fontSize: 14,
                      color: color.whiteAlpha.a60,
                      textAlign: "center",
                    }}
                  >
                    Not now
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </SafeAreaView>
    </ForestBackground>
  );
}
