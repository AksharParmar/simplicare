// Onboarding: three pages, one decision each, no typing.
//   1. What matters most? (one tap; shapes the next page's copy)
//   2. Turn on reminders (OS notification prompt)
//   3. Start: on this device, create an account, or sign in
// Pages advance by answering, not by swiping, so nobody lands on a page
// without having answered the one before. The `step` param (1-3) picks the
// starting page so deep links to /onboarding/2 etc. still work.
import { useLocalSearchParams, useRouter } from "expo-router";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  BackHandler,
  Image,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Extrapolation,
  FadeIn,
  FadeInDown,
  interpolate,
  interpolateColor,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { useAuth } from "../../../lib/auth-context";
import { requestPermissions } from "../../../lib/notifications";
import { LegalFooter } from "../../../src/components/feature/LegalFooter";
import { ForestBackground } from "../../../src/components/layout/ForestBackground";
import { Button } from "../../../src/components/primitives/Button";
import { GlassCard } from "../../../src/components/primitives/GlassCard";
import { GlassPill } from "../../../src/components/primitives/GlassPill";
import { Icon, type IconName } from "../../../src/components/primitives/Icon";
import { Tappable } from "../../../src/components/primitives/Tappable";
import { pressScale } from "../../../src/theme/motion";
import { color, font, radius, track } from "../../../src/theme/tokens";
import { haptic } from "../../../src/utils/haptics";

const TOTAL = 3;
const DOT = 7;
const DOT_ACTIVE = 22;
// Long enough to see the chosen answer light up before the page moves on.
const ANSWER_ADVANCE_MS = 280;

// Staggered first-show entrance for the pieces of a page.
const rise = (i: number) => FadeInDown.duration(420).delay(120 + i * 90);

// One pagination dot. Width and colour follow the scroll position continuously,
// so the active pill stretches across as the page slides.
function Dot({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const input = [index - 1, index, index + 1];
    return {
      width: interpolate(progress.value, input, [DOT, DOT_ACTIVE, DOT], Extrapolation.CLAMP),
      backgroundColor: interpolateColor(progress.value, input, [
        color.whiteAlpha.a30,
        color.sage,
        color.whiteAlpha.a30,
      ]),
    };
  });
  return <Animated.View style={[{ height: DOT, borderRadius: 999 }, style]} />;
}

function Dots({ progress, page }: { progress: SharedValue<number>; page: number }) {
  return (
    <View
      accessible
      accessibilityLabel={`Step ${page + 1} of ${TOTAL}`}
      style={{ flexDirection: "row", gap: 8, justifyContent: "center" }}
    >
      {Array.from({ length: TOTAL }).map((_, i) => (
        <Dot key={i} index={i} progress={progress} />
      ))}
    </View>
  );
}

// A full-width page whose content drifts and fades slightly against the slide,
// giving the pager a touch of depth. `actions` sit pinned to the bottom.
function Page({
  index,
  current,
  progress,
  width,
  children,
  actions,
}: {
  index: number;
  // Only the page on screen is exposed to screen readers; the others sit
  // off to the side but would otherwise still be swipeable-to.
  current: boolean;
  progress: SharedValue<number>;
  width: number;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const input = [index - 1, index, index + 1];
    return {
      opacity: interpolate(progress.value, input, [0.35, 1, 0.35], Extrapolation.CLAMP),
      transform: [
        {
          translateX: interpolate(
            progress.value,
            input,
            [width * 0.12, 0, -width * 0.12],
            Extrapolation.CLAMP
          ),
        },
      ],
    };
  });
  return (
    <View
      style={{ width, paddingHorizontal: 26 }}
      accessibilityElementsHidden={!current}
      importantForAccessibility={current ? "auto" : "no-hide-descendants"}
    >
      <Animated.View style={[{ flex: 1 }, style]}>
        <View style={{ flex: 1, justifyContent: "center", gap: 26 }}>{children}</View>
        {actions ? <View style={{ gap: 12 }}>{actions}</View> : null}
      </Animated.View>
    </View>
  );
}

function Title({ children }: { children: ReactNode }) {
  return (
    <Text
      accessibilityRole="header"
      style={{ fontFamily: font.serif, fontSize: 36, letterSpacing: track(36), color: "#fff", lineHeight: 40 }}>
      {children}
    </Text>
  );
}

function Accent({ children }: { children: ReactNode }) {
  return <Text style={{ fontFamily: font.serifItalic, color: color.sage }}>{children}</Text>;
}

function Subtitle({ children }: { children: ReactNode }) {
  return (
    <Text style={{ fontFamily: font.light, fontSize: 16, color: color.whiteAlpha.a72, marginTop: 12, lineHeight: 22 }}>
      {children}
    </Text>
  );
}

function TextLink({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <Tappable dim scaleTo={1} onPress={onPress} hitSlop={8} accessibilityRole="button">
      <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a60, textAlign: "center" }}>
        {children}
      </Text>
    </Tappable>
  );
}

type Goal = "never-miss" | "juggle" | "streak";

const GOALS: { id: Goal; icon: IconName; label: string }[] = [
  { id: "never-miss", icon: "Bell", label: "Never missing a dose" },
  { id: "juggle", icon: "Pill", label: "Keeping several meds straight" },
  { id: "streak", icon: "Flame", label: "Staying consistent long-term" },
];

// Page 2's promise, in the words of the goal they picked.
const REMINDER_TITLE: Record<Goal, ReactNode> = {
  "never-miss": (
    <>
      We&apos;ll make sure you <Accent>never miss</Accent> one.
    </>
  ),
  juggle: (
    <>
      Every med, <Accent>right on time</Accent>.
    </>
  ),
  streak: (
    <>
      Build a streak <Accent>that lasts</Accent>.
    </>
  ),
};

function GoalOption({
  icon,
  label,
  selected,
  onPress,
}: {
  icon: IconName;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Tappable
      scaleTo={pressScale.card}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <GlassCard
        variant="glass"
        style={{
          padding: 18,
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
        }}
      >
        {/* GlassCard paints its own fill and border over any passed in, so the
            selected tint is a layer of its own. */}
        {selected ? (
          <Animated.View
            entering={FadeIn.duration(160)}
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: radius.card,
                borderWidth: 1.5,
                borderColor: color.sage,
                backgroundColor: "rgba(93,202,165,0.18)",
              },
            ]}
          />
        ) : null}
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 12,
            backgroundColor: selected ? color.sage : color.whiteAlpha.a14,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={icon} size={20} color="#fff" />
        </View>
        <Text style={{ flex: 1, fontFamily: font.medium, fontSize: 16, color: "#fff" }}>{label}</Text>
        {selected ? <Icon name="Check" size={20} color={color.sage} strokeWidth={2.4} /> : null}
      </GlassCard>
    </Tappable>
  );
}

// What a reminder will look like: the outcome, rather than a bell icon.
function ReminderPreview() {
  return (
    <GlassCard variant="glass" style={{ padding: 14, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Image
        source={require("../../../assets/images/icon.png")}
        style={{ width: 38, height: 38, borderRadius: 9 }}
        accessibilityIgnoresInvertColors
      />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ fontFamily: font.medium, fontSize: 14, color: "#fff" }}>Time for your medication</Text>
          <Text style={{ fontFamily: font.regular, fontSize: 12, color: color.whiteAlpha.a60 }}>now</Text>
        </View>
        <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a80, marginTop: 2 }}>
          Metformin · 500 mg
        </Text>
      </View>
    </GlassCard>
  );
}

export default function OnboardingScreen() {
  const params = useLocalSearchParams<{ step: string }>();
  const router = useRouter();
  const { useLocal } = useAuth();
  const { width } = useWindowDimensions();
  const initialStep = Number(params.step ?? "1");
  // 0-based page index the pager opens on (route param is 1-based).
  const initialPage = Math.max(0, Math.min(TOTAL - 1, (Number.isFinite(initialStep) ? initialStep : 1) - 1));

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  // Scroll position measured in pages (0 → 2), driving dots and parallax.
  const progress = useSharedValue(initialPage);
  const lastPage = useSharedValue(initialPage);
  const [page, setPage] = useState(initialPage);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [starting, setStarting] = useState(false);
  const positioned = useRef(false);
  const isLast = page === TOTAL - 1;

  const onPageChange = useCallback((next: number) => {
    setPage(next);
    haptic.selection();
  }, []);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      if (width <= 0) return;
      const p = e.contentOffset.x / width;
      progress.value = p;
      const idx = Math.max(0, Math.min(TOTAL - 1, Math.round(p)));
      if (idx !== lastPage.value) {
        lastPage.value = idx;
        scheduleOnRN(onPageChange, idx);
      }
    },
  });

  const scrollToPage = (i: number) => {
    scrollRef.current?.scrollTo({ x: i * width, animated: true });
  };

  const onPickGoal = (g: Goal) => {
    setGoal(g);
    setTimeout(() => scrollToPage(1), ANSWER_ADVANCE_MS);
  };

  // Fires the OS notification prompt (iOS + Android 13+), then moves on
  // whatever the answer. "Not now" just moves on.
  const onAllowNotifications = async () => {
    try {
      await requestPermissions();
    } catch {
      /* denied or unavailable — continue regardless */
    }
    scrollToPage(2);
  };

  // Local-first: the default is no account at all. A name can be added later
  // from the You tab.
  const onStartOnDevice = async () => {
    if (starting) return;
    setStarting(true);
    try {
      // useLocal is a context method (enters local/guest mode), not a React hook.
      // eslint-disable-next-line react-hooks/rules-of-hooks
      await useLocal();
      // Navigate explicitly — the NavGate doesn't move local users out of (auth).
      router.replace("/(app)/home" as never);
    } finally {
      setStarting(false);
    }
  };

  const goBack = () => {
    if (page > 0) scrollToPage(page - 1);
    else if (router.canGoBack()) router.back();
    else router.replace("/(auth)/splash" as never);
  };

  // Android back steps back through the pages before leaving onboarding.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (page === 0) return false;
      scrollRef.current?.scrollTo({ x: (page - 1) * width, animated: true });
      return true;
    });
    return () => sub.remove();
  }, [page, width, scrollRef]);

  // Pages move on their own (after a goal is picked); tell screen readers.
  const announced = useRef(page);
  useEffect(() => {
    if (announced.current === page) return;
    announced.current = page;
    AccessibilityInfo.announceForAccessibility(`Step ${page + 1} of ${TOTAL}`);
  }, [page]);

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={{ flex: 1, paddingTop: 12, paddingBottom: 24 }}>
          <Animated.View
            entering={FadeIn.duration(300)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              minHeight: 32,
              paddingHorizontal: 26,
            }}
          >
            <Tappable
              scaleTo={pressScale.icon}
              onPress={goBack}
              hitSlop={8}
              style={{ marginLeft: -6, width: 44 }}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Icon name="ChevronLeft" size={26} color="#FFFFFF" />
            </Tappable>
            <Dots progress={progress} page={page} />
            {/* Stays mounted on the last page (hidden) so the dots stay centred. */}
            <View style={{ width: 44, alignItems: "flex-end", opacity: isLast ? 0 : 1 }}>
              <Tappable
                dim
                scaleTo={1}
                onPress={() => scrollToPage(TOTAL - 1)}
                hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }}
                disabled={isLast}
                accessibilityRole="button"
                accessibilityElementsHidden={isLast}
                importantForAccessibility={isLast ? "no-hide-descendants" : "auto"}
              >
                <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a60 }}>Skip</Text>
              </Tappable>
            </View>
          </Animated.View>

          <Animated.ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            scrollEnabled={false}
            bounces={false}
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={onScroll}
            contentOffset={{ x: initialPage * width, y: 0 }}
            onLayout={() => {
              // contentOffset isn't honoured everywhere (Android) — position
              // once, without animation, on first layout.
              if (positioned.current || initialPage === 0) return;
              positioned.current = true;
              scrollRef.current?.scrollTo({ x: initialPage * width, animated: false });
            }}
            style={{ flex: 1 }}
          >
            <Page index={0} current={page === 0} progress={progress} width={width}>
              <Animated.View entering={rise(0)}>
                <Title>
                  What matters <Accent>most</Accent> to you?
                </Title>
                <Subtitle>Pick one.</Subtitle>
              </Animated.View>
              <View style={{ gap: 12 }} accessibilityRole="radiogroup">
                {GOALS.map((g, i) => (
                  <Animated.View key={g.id} entering={rise(i + 1)}>
                    <GoalOption
                      icon={g.icon}
                      label={g.label}
                      selected={goal === g.id}
                      onPress={() => onPickGoal(g.id)}
                    />
                  </Animated.View>
                ))}
              </View>
            </Page>

            <Page
              index={1}
              current={page === 1}
              progress={progress}
              width={width}
              actions={
                <>
                  <Button onPress={onAllowNotifications}>Turn on reminders</Button>
                  <TextLink onPress={() => scrollToPage(2)}>Not now</TextLink>
                </>
              }
            >
              <ReminderPreview />
              <View>
                <Title>{REMINDER_TITLE[goal ?? "never-miss"]}</Title>
                <Subtitle>Turn on reminders and we&apos;ll nudge you the moment a dose is due.</Subtitle>
              </View>
            </Page>

            <Page
              index={2}
              current={page === 2}
              progress={progress}
              width={width}
              actions={
                <>
                  <Button onPress={onStartOnDevice} loading={starting}>
                    Start using SimpliCare
                  </Button>
                  <GlassPill onPress={() => router.push("/(auth)/sign-up" as never)}>
                    Create an account to sync
                  </GlassPill>
                  <TextLink onPress={() => router.push("/(auth)/sign-in" as never)}>
                    I already have an account
                  </TextLink>
                  <LegalFooter consent style={{ marginTop: 4 }} />
                </>
              }
            >
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 22,
                  backgroundColor: color.whiteAlpha.a14,
                  borderWidth: 1,
                  borderColor: color.whiteAlpha.a25,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon name="Shield" size={34} color="#fff" strokeWidth={1.6} />
              </View>
              <View>
                <Title>
                  You&apos;re <Accent>all set</Accent>.
                </Title>
                <Subtitle>
                  Your meds stay private on this phone. No account needed — add one anytime to back up and sync.
                </Subtitle>
              </View>
            </Page>
          </Animated.ScrollView>
        </View>
      </SafeAreaView>
    </ForestBackground>
  );
}
