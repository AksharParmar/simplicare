// AI assistant (cloud-only; gated for guests). Loads per-account 7-day local chat history.
import { useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { GestureDetector, GestureHandlerRootView, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  FadeIn,
  FadeInDown,
  FadeOut,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import Markdown from "react-native-markdown-display";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { type ChatMessage, sendChat } from "../../../lib/api/chat";
import { cloudErrorMessage } from "../../../lib/api/cloud-errors";
import { type Medication, sortByTime, toMedication } from "../../../lib/api/medications";
import {
  CHAT_RETENTION_DAYS,
  type ChatSession,
  daysUntilExpiry,
  deleteSession,
  loadSessions,
  saveSession,
} from "../../../lib/chat-history";
import { useAuth } from "../../../lib/auth-context";
import { useStore } from "../../../lib/store";
import { AiConsentSheet } from "../../../src/components/feature/AiConsentSheet";
import { CloudGate } from "../../../src/components/feature/CloudGate";
import { VerifyEmailGate } from "../../../src/components/feature/VerifyEmailGate";
import { ForestBackground } from "../../../src/components/layout/ForestBackground";
import { Icon } from "../../../src/components/primitives/Icon";
import { Pill } from "../../../src/components/primitives/Pill";
import { usePressScale } from "../../../src/hooks/usePressScale";
import { appleSpringify, pressScale, project, rubberband, spring, timing } from "../../../src/theme/motion";
import { color, font, track } from "../../../src/theme/tokens";
import {
  type AiConsent,
  getAiConsent,
  peekAiConsent,
  setAiConsent,
  subscribeAiConsent,
} from "../../../src/utils/ai-consent";
import { haptic } from "../../../src/utils/haptics";
import { Tappable } from "../../../src/components/primitives/Tappable";

// Clearance so the input bar floats above the absolute FloatingTabBar
// (bottom: 24, height: 74).
const TAB_BAR_CLEARANCE = 92;

// Roughly the iOS keyboard curve, so the input bar's padding change rides
// along with the keyboard instead of jumping.
const KEYBOARD_TIMING = { duration: 250, easing: Easing.bezier(0.17, 0.59, 0.4, 0.77) };

// New bubbles rise a few points and settle; subtle enough for every message.
const BUBBLE_ENTERING = appleSpringify(FadeInDown.springify())
  .withInitialValues({ transform: [{ translateY: 12 }] });

// Swipe-to-close thresholds for the history drawer.
const DRAWER_CLOSE_FRACTION = 0.35;

// Markdown styling for assistant replies: white text on the glass bubble.
const MD_STYLES = {
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: "#fff" },
  paragraph: { marginTop: 0, marginBottom: 8, color: "#fff" },
  strong: { fontFamily: font.medium, color: "#fff" },
  em: { fontStyle: "italic" as const, color: "#fff" },
  bullet_list: { marginTop: 2, marginBottom: 2 },
  ordered_list: { marginTop: 2, marginBottom: 2 },
  list_item: { marginVertical: 2, color: "#fff" },
  bullet_list_icon: { color: color.sage },
  ordered_list_icon: { color: color.sage },
  heading1: { fontFamily: font.medium, fontSize: 18, color: "#fff", marginBottom: 4 },
  heading2: { fontFamily: font.medium, fontSize: 16, color: "#fff", marginBottom: 4 },
  link: { color: color.sage },
  code_inline: {
    backgroundColor: "rgba(255,255,255,0.16)",
    color: "#fff",
    borderRadius: 5,
    paddingHorizontal: 4,
    fontSize: 14,
  },
  // The library defaults give these a light background, unreadable under our
  // white text on the dark glass bubble, so restyle them to match.
  blockquote: {
    backgroundColor: "rgba(255,255,255,0.10)",
    borderColor: color.sage,
    borderLeftWidth: 3,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginVertical: 6,
    borderRadius: 8,
  },
  code_block: {
    backgroundColor: "rgba(0,0,0,0.25)",
    color: "#fff",
    borderWidth: 0,
    borderRadius: 8,
    padding: 10,
    fontSize: 13,
  },
  fence: {
    backgroundColor: "rgba(0,0,0,0.25)",
    color: "#fff",
    borderWidth: 0,
    borderRadius: 8,
    padding: 10,
    fontSize: 13,
  },
  hr: { backgroundColor: "rgba(255,255,255,0.25)" },
};

function relTime(ts: number): string {
  const days = Math.floor((Date.now() - ts) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

function suggestionsFor(meds: Medication[]): string[] {
  const first = meds[0]?.name;
  if (!meds.length) {
    return [
      "What can you help me with?",
      "How do I add a medication?",
      "What does “twice daily” mean?",
      "How do reminders work?",
    ];
  }
  const supps = meds.filter((m) => m.kind === "supplement");
  const rx = meds.filter((m) => m.kind === "medication");
  // Mixed lists lead with the question people most often miss.
  if (supps.length && rx.length) {
    return [
      `Can ${supps[0].name} interact with ${rx[0].name}?`,
      "What do I take in the morning?",
      `What is ${rx[0].name} used for?`,
      `Should ${supps[0].name} be taken with food?`,
    ];
  }
  if (supps.length) {
    return [
      "What's in my routine today?",
      `What is ${supps[0].name} usually taken for?`,
      `Is ${supps[0].name} better with food?`,
      "Can supplements interact with medications?",
    ];
  }
  return [
    "What do I take in the morning?",
    "When is my next dose?",
    first ? `What is ${first} used for?` : "What are my medications?",
    first ? `What are common side effects of ${first}?` : "Common medication side effects",
  ];
}

// Links in model output are untrusted: only open plain https URLs (no
// tel:, sms:, intent:, custom app schemes, etc.). Returning false stops the
// markdown renderer from opening the link itself.
function openSafeLink(url: string): boolean {
  if (/^https:\/\//i.test(url)) Linking.openURL(url).catch(() => {});
  return false;
}

// Report flow for AI-generated replies (Play/App Store generative-AI policy:
// users must be able to flag offensive AI content from inside the app).
function reportResponse(content: string) {
  Alert.alert(
    "Report this response?",
    "Flag this AI response as inappropriate or unsafe. Your report opens an email to our team with the response text attached.",
    [
      { text: "Cancel", style: "cancel" },
      {
        text: "Report",
        style: "destructive",
        onPress: () => {
          const subject = encodeURIComponent("Report: AI assistant response");
          const body = encodeURIComponent(
            `I'd like to report this AI assistant response:\n\n---\n${content.slice(0, 1500)}\n---\n\nReason (optional): `
          );
          Linking.openURL(`mailto:support@simplicare.com?subject=${subject}&body=${body}`).catch(() => {
            Alert.alert(
              "Couldn't open email",
              "Please email support@simplicare.com with the response you'd like to report."
            );
          });
        },
      },
    ]
  );
}

// `animate` is only true for messages appended in this session; restored
// history and switched-to chats appear in place without replaying entrances.
function Bubble({ message, animate }: { message: ChatMessage; animate: boolean }) {
  const isUser = message.role === "user";
  return (
    <Animated.View
      entering={animate ? BUBBLE_ENTERING : undefined}
      style={{ alignSelf: isUser ? "flex-end" : "flex-start", maxWidth: "86%", marginBottom: 10 }}
    >
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderRadius: 20,
          borderBottomRightRadius: isUser ? 6 : 20,
          borderBottomLeftRadius: isUser ? 20 : 6,
          backgroundColor: isUser ? color.teal : "rgba(255,255,255,0.13)",
          borderWidth: 1,
          borderColor: isUser ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.16)",
        }}
      >
        {isUser ? (
          <Text style={{ fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: "#fff" }}>
            {message.content}
          </Text>
        ) : (
          <Markdown style={MD_STYLES} onLinkPress={openSafeLink}>
            {message.content}
          </Markdown>
        )}
      </View>
      {!isUser ? (
        <Pressable
          onPress={() => reportResponse(message.content)}
          hitSlop={{ top: 12, bottom: 12, left: 10, right: 16 }}
          accessibilityRole="button"
          accessibilityLabel="Report this response"
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            alignSelf: "flex-start",
            marginTop: 4,
            marginLeft: 6,
            opacity: pressed ? 0.5 : 0.75,
          })}
        >
          <Icon name="Flag" size={12} color="#fff" strokeWidth={2} />
          <Text style={{ fontFamily: font.regular, fontSize: 12, color: "#fff" }}>Report</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

function TypingDot({ phase, progress }: { phase: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    // Each dot trails the previous one by `phase` of a cycle; the cosine bump
    // is continuous across the 1→0 wrap, so the wave never hitches.
    const t = (progress.value - phase + 1) % 1;
    const v = 0.5 - 0.5 * Math.cos(t * 2 * Math.PI);
    return { opacity: 0.35 + v * 0.65, transform: [{ translateY: -v * 3 }] };
  });
  return (
    <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: "#fff" }, style]} />
  );
}

function TypingDots() {
  const progress = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  // Linear 0→1 loop the dots read with phase offsets. Started once on mount
  // (not in render) so re-renders don't restart it. With Reduce Motion the
  // dots hold still at a mid opacity instead of looping.
  useEffect(() => {
    if (reduceMotion) {
      progress.value = 0.5;
      return;
    }
    progress.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(progress);
  }, [progress, reduceMotion]);
  useEffect(() => {
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility("Assistant is replying");
  }, []);
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      accessible
      accessibilityLabel="Assistant is replying"
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        gap: 4,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderRadius: 20,
        borderBottomLeftRadius: 6,
        backgroundColor: "rgba(255,255,255,0.13)",
        marginBottom: 10,
      }}
    >
      {[0, 0.18, 0.36].map((p, i) => (
        <TypingDot key={i} phase={p} progress={progress} />
      ))}
    </Animated.View>
  );
}

// A reply that didn't arrive: says why and offers to ask again. Kept out of
// the message list so it's never saved or sent back to the model.
function ReplyFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  useEffect(() => {
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      accessibilityLiveRegion="polite"
      style={{
        alignSelf: "flex-start",
        maxWidth: "88%",
        gap: 10,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 20,
        borderBottomLeftRadius: 6,
        borderWidth: 1,
        borderColor: "rgba(255,193,181,0.4)",
        marginBottom: 10,
      }}
    >
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
        <Icon name="CircleAlert" size={16} color="#FFC1B5" strokeWidth={2} />
        <Text style={{ fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: "#FFFFFF", flexShrink: 1 }}>
          {message}
        </Text>
      </View>
      <Pressable
        onPress={onRetry}
        hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel="Try again"
        style={({ pressed }) => ({
          alignSelf: "flex-start",
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          opacity: pressed ? 0.5 : 1,
          paddingVertical: 4,
        })}
      >
        <Icon name="RotateCcw" size={14} color={color.sage} strokeWidth={2} />
        <Text style={{ fontFamily: font.medium, fontSize: 14, color: color.sage }}>Try again</Text>
      </Pressable>
    </Animated.View>
  );
}

// Left drawer for previous chats. Springs in from off-screen, follows the
// finger on a leftward swipe, and plays its exit before the Modal unmounts.
// `open` is the caller's intent, `mounted` keeps the Modal up until the slide
// out finishes.
function HistoryDrawer({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(width * 0.82, 340);

  const [mounted, setMounted] = useState(open);
  // Mount in the same render `open` flips on, so the slide-in starts at once.
  if (open && !mounted) setMounted(true);

  const tx = useSharedValue(-drawerWidth);
  const dragStart = useSharedValue(0);
  const openRef = useRef(open);
  // Set when a swipe already started the exit (carrying the finger's velocity),
  // so the close effect doesn't restart it with a timing curve.
  const swipeClosed = useRef(false);

  const finishClose = useCallback(() => {
    // A reopen may have raced the exit animation, so only unmount if still closed.
    if (!openRef.current) setMounted(false);
  }, []);

  const closeFromSwipe = useCallback(() => {
    openRef.current = false;
    swipeClosed.current = true;
    onClose();
  }, [onClose]);

  useEffect(() => {
    const wasOpen = openRef.current;
    openRef.current = open;
    if (open) {
      if (!wasOpen) haptic.light();
      tx.set(withSpring(0, spring.sheet));
    } else if (swipeClosed.current) {
      swipeClosed.current = false;
    } else {
      // Exits along the same path it entered, as a clamped spring so a grab
      // mid-exit picks it up from where it is.
      tx.set(
        withSpring(-drawerWidth, spring.dismiss, (finished) => {
          if (finished) scheduleOnRN(finishClose);
        })
      );
    }
  }, [open, drawerWidth, tx, finishClose]);

  const pan = usePanGesture({
    // Leftward drags only; vertical movement is left to the chat list.
    activeOffsetX: -12,
    failOffsetY: [-15, 15],
    onActivate: (e) => {
      "worklet";
      // Anchor to where the panel is now (minus the activation slop) so the
      // grab doesn't jump, even mid-animation.
      dragStart.set(tx.get() - e.translationX);
    },
    onUpdate: (e) => {
      "worklet";
      const x = dragStart.get() + e.translationX;
      // Pulling it further open stretches against resistance, not a wall.
      tx.set(x > 0 ? rubberband(x, drawerWidth) : Math.max(-drawerWidth, x));
    },
    onDeactivate: (e) => {
      "worklet";
      // Decide from where the flick would land, not where the finger let go.
      const shouldClose = tx.get() + project(e.velocityX) < -drawerWidth * DRAWER_CLOSE_FRACTION;
      if (shouldClose) {
        scheduleOnRN(closeFromSwipe);
        tx.set(
          withSpring(
            -drawerWidth,
            { ...spring.dismiss, velocity: e.velocityX },
            (finished) => {
              if (finished) scheduleOnRN(finishClose);
            }
          )
        );
      } else {
        tx.set(withSpring(0, { ...spring.fling, velocity: e.velocityX }));
      }
    },
  });

  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.get() }] }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(tx.get(), [-drawerWidth, 0], [0, 1], Extrapolation.CLAMP),
  }));

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      {/* A Modal is its own native window, so it needs its own gesture root. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <GestureDetector gesture={pan}>
          <View style={{ flex: 1 }}>
            <Animated.View
              style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.45)" }, backdropStyle]}
            >
              <Pressable
                style={{ flex: 1 }}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close chat history"
              />
            </Animated.View>
            <Animated.View
              style={[{ position: "absolute", top: 0, bottom: 0, left: 0, width: drawerWidth }, panelStyle]}
            >
              {children}
            </Animated.View>
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

export default function AIChatScreen() {
  const { user, isLocal, refreshUser } = useAuth();
  const store = useStore();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [meds, setMeds] = useState<Medication[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  // Why the last question got no reply (shown with a retry), or null.
  const [failure, setFailure] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Messages at or past this index play their entrance; anything loaded in
  // bulk (restored or switched-to history) sets it past the end.
  const [enterFrom, setEnterFrom] = useState(0);
  // Nothing is sent to the AI until the user allows it (App Store 5.1.2(i)).
  // The screen itself stays fully usable either way.
  const [consent, setConsent] = useState<AiConsent | undefined>(peekAiConsent);
  const [consentOpen, setConsentOpen] = useState(false);
  // The message waiting on the consent answer (typed text or a tapped chip).
  const pendingRef = useRef<string | null>(null);

  const historyPress = usePressScale(pressScale.icon);
  const sendPress = usePressScale(pressScale.icon);

  // Chat history is per cloud account (guests are gated out below).
  const historyUserId = user?.kind === "cloud" ? user.id : null;

  // The input bar normally floats above the tab bar; while the keyboard is up
  // the tab bar is covered, so drop the clearance and hug the keyboard instead.
  const [kbVisible, setKbVisible] = useState(false);
  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, () => {
      setKbVisible(true);
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    });
    const hide = Keyboard.addListener(hideEvent, () => setKbVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      store.meds
        .list()
        .then((docs) => setMeds(sortByTime(docs.map((d) => toMedication(d, false)))))
        .catch(() => {});
    }, [user, store])
  );

  useEffect(() => {
    getAiConsent()
      .then(setConsent)
      .catch(() => setConsent("unset"));
    return subscribeAiConsent(setConsent);
  }, []);

  // Restore this account's recent (<7 days) chats on open, resuming the most
  // recent conversation. Older chats live in the history panel.
  useEffect(() => {
    if (!historyUserId) return;
    let cancelled = false;
    loadSessions(historyUserId)
      .then((all) => {
        if (cancelled) return;
        setSessions(all);
        const latest = all[0];
        if (latest && latest.messages.length) {
          setActiveId(latest.id);
          setEnterFrom(latest.messages.length);
          setMessages(latest.messages.map(({ role, content }) => ({ role, content })));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [historyUserId]);

  // Stable so the drawer's swipe gesture isn't rebuilt every render.
  const closeHistory = useCallback(() => setHistoryOpen(false), []);

  const startNewChat = () => {
    setFailure(null);
    setMessages([]);
    setEnterFrom(0);
    setActiveId(null);
    setInput("");
    setHistoryOpen(false);
  };

  const openSession = (s: ChatSession) => {
    setFailure(null);
    setActiveId(s.id);
    setEnterFrom(s.messages.length);
    setMessages(s.messages.map(({ role, content }) => ({ role, content })));
    setHistoryOpen(false);
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
  };

  const removeSession = async (id: string) => {
    if (!historyUserId) return;
    await deleteSession(historyUserId, id).catch(() => {});
    const all = await loadSessions(historyUserId).catch(() => [] as ChatSession[]);
    setSessions(all);
    if (id === activeId) {
      setMessages([]);
      setEnterFrom(0);
      setActiveId(null);
    }
  };

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || sending) return;
    const current = consent ?? (await getAiConsent().catch(() => "unset" as const));
    if (current !== "granted") {
      // Ask first; the typed text stays in the box until it's actually sent.
      pendingRef.current = content;
      Keyboard.dismiss();
      setConsentOpen(true);
      return;
    }
    deliver(content);
  };

  const allowAi = () => {
    setConsentOpen(false);
    setAiConsent(true).catch(() => {});
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (pending) deliver(pending);
  };

  const declineAi = () => {
    setConsentOpen(false);
    pendingRef.current = null;
    setAiConsent(false).catch(() => {});
  };

  const closeConsent = useCallback(() => {
    setConsentOpen(false);
    pendingRef.current = null;
  }, []);

  // Asks for a reply to `history` (which ends with the user's message). A
  // failure is shown as its own row with a retry, never as an assistant
  // message: it isn't saved to history or sent back to the model.
  const requestReply = async (history: ChatMessage[]) => {
    setFailure(null);
    setSending(true);
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));

    const result = await sendChat(history, meds);
    if ("error" in result) {
      if (result.error === "unverified") {
        // Server says the email isn't verified (e.g. verified state changed
        // server-side); refresh so the verify gate below takes over.
        refreshUser().catch(() => {});
      }
      setSending(false);
      setFailure(
        result.error === "failed"
          ? "Couldn't get a reply. Check your connection and try again."
          : cloudErrorMessage(result.error, "the assistant")
      );
      haptic.error();
      return;
    }
    const final: ChatMessage[] = [...history, { role: "assistant", content: result.reply }];
    setMessages(final);
    setSending(false);
    // Persist the exchange (device-local, per account) so it's here next time.
    if (historyUserId) {
      try {
        const id = await saveSession(historyUserId, activeId, final);
        setActiveId(id);
        setSessions(await loadSessions(historyUserId));
      } catch {
        /* history is best-effort */
      }
    }
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  };

  const deliver = async (content: string) => {
    if (sending) return;
    haptic.light();
    // A new question replaces one that never got an answer.
    const base = failure && messages.at(-1)?.role === "user" ? messages.slice(0, -1) : messages;
    const next: ChatMessage[] = [...base, { role: "user", content }];
    setMessages(next);
    setInput("");
    await requestReply(next);
  };

  const retry = () => {
    if (sending || messages.at(-1)?.role !== "user") return;
    haptic.light();
    void requestReply(messages);
  };

  const empty = messages.length === 0;
  const canSend = !!input.trim() && !sending;

  // Input bar clearance eases between "above the tab bar" and "on the keyboard".
  const inputBarBottom = kbVisible ? 10 : insets.bottom + TAB_BAR_CLEARANCE;
  const inputBarStyle = useAnimatedStyle(() => ({
    paddingBottom: withTiming(inputBarBottom, KEYBOARD_TIMING),
  }));

  // Send button fades between its idle and ready colours instead of snapping.
  const sendReadyStyle = useAnimatedStyle(() => ({
    backgroundColor: withTiming(canSend ? color.teal : "rgba(255,255,255,0.16)", timing.fast),
    transform: [{ scale: withTiming(canSend ? 1 : 0.94, timing.fast) }],
  }));

  // Guest users have no session to authorize the (authenticated) assistant call.
  if (isLocal) {
    return (
      <ForestBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <View style={{ paddingHorizontal: 24, paddingTop: 6, alignItems: "center" }}>
            <Text style={{ fontFamily: font.serif, fontSize: 26, letterSpacing: track(26), color: "#fff" }}>Assistant</Text>
          </View>
          <CloudGate
            tone="dark"
            feature="the assistant"
            icon="MessageSquare"
            description="Answers come from our server, so your question and medication list leave this phone. That needs an account, which is free."
          />
        </SafeAreaView>
      </ForestBackground>
    );
  }

  // Signed in but unverified: the server won't answer until the email is
  // confirmed, so explain that up front instead of failing per message.
  if (user?.kind === "cloud" && !user.emailVerified) {
    return (
      <ForestBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <View style={{ paddingHorizontal: 24, paddingTop: 6, alignItems: "center" }}>
            <Text style={{ fontFamily: font.serif, fontSize: 26, letterSpacing: track(26), color: "#fff" }}>Assistant</Text>
          </View>
          <VerifyEmailGate tone="dark" feature="the assistant" />
        </SafeAreaView>
      </ForestBackground>
    );
  }

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === "ios" ? insets.top + 8 : 0}
        >
          {/* Header: hamburger opens previous chats */}
          <View style={{ paddingHorizontal: 24, paddingTop: 6, paddingBottom: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
              <Animated.View style={[{ position: "absolute", left: 0 }, historyPress.style]}>
                <Pressable
                  onPress={() => setHistoryOpen(true)}
                  onPressIn={historyPress.onPressIn}
                  onPressOut={historyPress.onPressOut}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Chat history"
                  style={({ pressed }) => ({
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: pressed ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.12)",
                    alignItems: "center",
                    justifyContent: "center",
                  })}
                >
                  <Icon name="History" size={19} color="#fff" strokeWidth={2} />
                </Pressable>
              </Animated.View>
              <Text style={{ fontFamily: font.serif, fontSize: 26, letterSpacing: track(26), color: "#fff" }}>Assistant</Text>
            </View>
            <View style={{ alignItems: "center", marginTop: 8, gap: 6 }}>
              <Pill tone="glass" leftIcon={<Icon name="Info" size={12} color="#fff" />}>
                Informational only, not medical advice
              </Pill>
              {messages.length > 0 ? (
                <Text style={{ fontFamily: font.regular, fontSize: 11, color: "rgba(255,255,255,0.55)" }}>
                  Saved on this device · auto-deletes after {CHAT_RETENTION_DAYS} days
                </Text>
              ) : null}
            </View>
          </View>

          <ScrollView
            ref={scrollRef}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 18, flexGrow: 1 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          >
            {empty ? (
              <Animated.View
                entering={FadeIn.duration(220)}
                exiting={FadeOut.duration(140)}
                style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 14, paddingBottom: 30 }}
              >
                <Icon name="MessageSquare" size={32} color={color.sage} strokeWidth={1.75} />
                <Text style={{ fontFamily: font.serif, fontSize: 30, letterSpacing: track(30), color: "#fff", textAlign: "center" }}>
                  How can I help?
                </Text>
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 14,
                    color: "rgba(255,255,255,0.72)",
                    textAlign: "center",
                    maxWidth: 280,
                    lineHeight: 20,
                  }}
                >
                  Ask about your medications, your schedule, or how SimpliCare works.
                </Text>
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 13,
                    color: "rgba(255,255,255,0.72)",
                    textAlign: "center",
                    maxWidth: 280,
                    lineHeight: 18,
                  }}
                >
                  Not for emergencies. If you think you’re having one, call your local emergency number.
                </Text>
              </Animated.View>
            ) : (
              messages.map((m, i) => <Bubble key={i} message={m} animate={i >= enterFrom} />)
            )}
            {sending ? <TypingDots /> : null}
            {failure && !sending ? <ReplyFailed message={failure} onRetry={retry} /> : null}
          </ScrollView>

          {/* Suggestions (only before the first message) */}
          {empty ? (
            <Animated.View
              exiting={FadeOut.duration(140)}
              style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 8 }}
            >
              {suggestionsFor(meds).map((s, i) => (
                // Short rise with a light stagger, so the chips settle in
                // rather than dropping in as one block.
                <Animated.View
                  key={s}
                  entering={FadeInDown.duration(300)
                    .delay(i * 45)
                    .easing(Easing.out(Easing.cubic))
                    .withInitialValues({ transform: [{ translateY: 10 }] })}
                >
                  <Pressable
                    onPress={() => send(s)}
                    accessibilityRole="button"
                    accessibilityLabel={s}
                    style={({ pressed }) => ({
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      borderRadius: 16,
                      backgroundColor: pressed ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.11)",
                      borderWidth: 1,
                      borderColor: "rgba(255,255,255,0.16)",
                    })}
                  >
                    <Text style={{ fontFamily: font.regular, fontSize: 14, color: "#fff", flex: 1 }}>{s}</Text>
                    <Icon name="ChevronRight" size={16} color="rgba(255,255,255,0.5)" />
                  </Pressable>
                </Animated.View>
              ))}
            </Animated.View>
          ) : null}

          {consent === "declined" ? (
            <Animated.View
              entering={FadeIn.duration(180)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginHorizontal: 20,
                marginBottom: 4,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 14,
                backgroundColor: "rgba(255,255,255,0.08)",
              }}
            >
              <Icon name="Shield" size={14} color="rgba(255,255,255,0.7)" />
              <Text
                style={{
                  flex: 1,
                  fontFamily: font.regular,
                  fontSize: 13,
                  lineHeight: 18,
                  color: "rgba(255,255,255,0.75)",
                }}
              >
                AI sharing is off, so nothing gets sent.
              </Text>
              <Pressable
                onPress={() => setConsentOpen(true)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Review AI sharing choice"
              >
                <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.sage }}>Review</Text>
              </Pressable>
            </Animated.View>
          ) : null}

          {/* Input bar: floats above the tab bar; hugs the keyboard when open */}
          <Animated.View
            style={[
              {
                flexDirection: "row",
                alignItems: "flex-end",
                gap: 8,
                paddingHorizontal: 14,
                paddingTop: 6,
              },
              inputBarStyle,
            ]}
          >
            <View
              style={{
                flex: 1,
                minHeight: 44,
                maxHeight: 110,
                borderRadius: 22,
                paddingHorizontal: 16,
                paddingVertical: Platform.OS === "ios" ? 12 : 6,
                backgroundColor: "rgba(0,8,6,0.35)",
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.14)",
                justifyContent: "center",
              }}
            >
              <TextInput
                value={input}
                onChangeText={setInput}
                placeholder="Ask about your meds…"
                accessibilityLabel="Message the assistant"
                placeholderTextColor="rgba(255,255,255,0.5)"
                multiline
                style={{ fontFamily: font.regular, fontSize: 15, color: "#fff", maxHeight: 90, paddingTop: 0, paddingBottom: 0 }}
                onSubmitEditing={() => send(input)}
                returnKeyType="send"
                editable={!sending}
              />
            </View>
            <Animated.View style={sendPress.style}>
              <Pressable
                onPress={() => send(input)}
                onPressIn={sendPress.onPressIn}
                onPressOut={sendPress.onPressOut}
                disabled={!canSend}
                accessibilityRole="button"
                accessibilityLabel="Send"
                accessibilityState={{ disabled: !canSend }}
              >
                <Animated.View
                  style={[
                    {
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      alignItems: "center",
                      justifyContent: "center",
                    },
                    sendReadyStyle,
                  ]}
                >
                  <Icon name="Send" size={19} color="#fff" strokeWidth={2.2} />
                </Animated.View>
              </Pressable>
            </Animated.View>
          </Animated.View>
        </KeyboardAvoidingView>

        {/* Previous chats: slide-over panel */}
        <HistoryDrawer open={historyOpen} onClose={closeHistory}>
          <View
            style={{
              flex: 1,
              backgroundColor: "#04342C",
              paddingTop: insets.top + 14,
              paddingBottom: insets.bottom + 16,
              paddingHorizontal: 18,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontFamily: font.serif, fontSize: 26, letterSpacing: track(26), color: "#fff" }}>Your chats</Text>
              <Tappable
                scaleTo={pressScale.icon}
                onPress={closeHistory}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close chat history"
              >
                <Icon name="X" size={20} color="rgba(255,255,255,0.7)" />
              </Tappable>
            </View>
            <Text
              style={{
                fontFamily: font.regular,
                fontSize: 12,
                color: "rgba(255,255,255,0.6)",
                marginTop: 8,
                lineHeight: 17,
              }}
            >
              Chats stay on this device and delete automatically {CHAT_RETENTION_DAYS} days after the
              last message.
            </Text>

            <Pressable
              onPress={startNewChat}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                marginTop: 16,
                paddingVertical: 12,
                borderRadius: 16,
                backgroundColor: pressed ? "rgba(29,158,117,0.85)" : color.teal,
              })}
            >
              <Icon name="Plus" size={16} color="#fff" strokeWidth={2.4} />
              <Text style={{ fontFamily: font.medium, fontSize: 14, color: "#fff" }}>New chat</Text>
            </Pressable>

            <ScrollView style={{ marginTop: 14 }} showsVerticalScrollIndicator={false}>
              {sessions.length === 0 ? (
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 13,
                    color: "rgba(255,255,255,0.5)",
                    textAlign: "center",
                    marginTop: 30,
                  }}
                >
                  No previous chats yet
                </Text>
              ) : (
                sessions.map((s) => {
                  const isActive = s.id === activeId;
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => openSession(s)}
                      accessibilityRole="button"
                      accessibilityLabel={`${s.title}, ${relTime(s.updatedAt)}`}
                      accessibilityState={{ selected: isActive }}
                      style={({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                        paddingVertical: 12,
                        paddingHorizontal: 12,
                        borderRadius: 14,
                        marginBottom: 6,
                        backgroundColor: isActive
                          ? "rgba(255,255,255,0.16)"
                          : pressed
                            ? "rgba(255,255,255,0.1)"
                            : "rgba(255,255,255,0.05)",
                      })}
                    >
                      <Icon
                        name="MessageSquare"
                        size={16}
                        color={isActive ? color.sage : "rgba(255,255,255,0.55)"}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={{ fontFamily: font.medium, fontSize: 14, color: "#fff" }}
                        >
                          {s.title}
                        </Text>
                        <Text
                          style={{
                            fontFamily: font.regular,
                            fontSize: 11,
                            color: "rgba(255,255,255,0.5)",
                            marginTop: 2,
                          }}
                        >
                          {relTime(s.updatedAt)} · deletes in {daysUntilExpiry(s)}d
                        </Text>
                      </View>
                      <Tappable
                        scaleTo={pressScale.icon}
                        onPress={() => removeSession(s.id)}
                        hitSlop={8}
                        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: -10 }}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete chat: ${s.title}`}
                      >
                        <Icon name="Trash2" size={15} color="rgba(255,255,255,0.45)" />
                      </Tappable>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </HistoryDrawer>

        <AiConsentSheet
          visible={consentOpen}
          purpose="chat"
          onAllow={allowAi}
          onDecline={declineAi}
          onClose={closeConsent}
        />
      </SafeAreaView>
    </ForestBackground>
  );
}
