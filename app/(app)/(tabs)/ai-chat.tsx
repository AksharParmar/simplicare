// AI assistant (cloud-only; gated for guests). Loads per-account 7-day local chat history.
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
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
import { CloudGate } from "../../../src/components/feature/CloudGate";
import { VerifyEmailGate } from "../../../src/components/feature/VerifyEmailGate";
import { ForestBackground } from "../../../src/components/layout/ForestBackground";
import { Icon } from "../../../src/components/primitives/Icon";
import { Pill } from "../../../src/components/primitives/Pill";
import { color, font } from "../../../src/theme/tokens";

// Clearance so the input bar floats above the absolute FloatingTabBar
// (bottom: 24, height: 74).
const TAB_BAR_CLEARANCE = 92;

// Markdown styling for assistant replies — white text on the glass bubble.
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
  // The library defaults give these a light background — unreadable under our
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

function Bubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <Animated.View
      entering={FadeInDown.duration(220).springify().damping(18)}
      style={{ alignSelf: isUser ? "flex-end" : "flex-start", maxWidth: "86%", marginBottom: 10 }}
    >
      <View
        style={{
          paddingHorizontal: 15,
          paddingVertical: 11,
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
          hitSlop={8}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            alignSelf: "flex-start",
            marginTop: 4,
            marginLeft: 6,
            opacity: pressed ? 0.9 : 0.55,
          })}
        >
          <Icon name="Flag" size={11} color="#fff" strokeWidth={2} />
          <Text style={{ fontFamily: font.regular, fontSize: 11, color: "#fff" }}>Report</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

function TypingDot({ phase, progress }: { phase: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const v = Math.max(0, Math.sin((progress.value + phase) * Math.PI));
    return { opacity: 0.35 + v * 0.65, transform: [{ translateY: -v * 2 }] };
  });
  return (
    <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: "#fff" }, style]} />
  );
}

function TypingDots() {
  const progress = useSharedValue(0);
  // 0→1→0 loop the dots read with phase offsets.
  if (progress.value === 0) {
    progress.value = withRepeat(
      withSequence(withTiming(1, { duration: 600 }), withTiming(0, { duration: 600 })),
      -1
    );
  }
  return (
    <Animated.View
      entering={FadeIn}
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        gap: 5,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderRadius: 20,
        borderBottomLeftRadius: 6,
        backgroundColor: "rgba(255,255,255,0.13)",
        marginBottom: 10,
      }}
    >
      {[0, 0.33, 0.66].map((p, i) => (
        <TypingDot key={i} phase={p} progress={progress} />
      ))}
    </Animated.View>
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
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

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
          setMessages(latest.messages.map(({ role, content }) => ({ role, content })));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [historyUserId]);

  const startNewChat = () => {
    setMessages([]);
    setActiveId(null);
    setInput("");
    setHistoryOpen(false);
  };

  const openSession = (s: ChatSession) => {
    setActiveId(s.id);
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
      setActiveId(null);
    }
  };

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || sending) return;
    const next: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    setSending(true);
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));

    const result = await sendChat(next, meds);
    if ("error" in result && result.error === "unverified") {
      // Server says the email isn't verified (e.g. verified state changed
      // server-side) — refresh so the verify gate below takes over.
      refreshUser().catch(() => {});
    }
    const final: ChatMessage[] = [
      ...next,
      {
        role: "assistant",
        content: "reply" in result ? result.reply : cloudErrorMessage(result.error, "the assistant"),
      },
    ];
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

  const empty = messages.length === 0;

  // Guest users have no session to authorize the (authenticated) assistant call.
  if (isLocal) {
    return (
      <ForestBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <View style={{ paddingHorizontal: 24, paddingTop: 6, alignItems: "center" }}>
            <Text style={{ fontFamily: font.serif, fontSize: 26, color: "#fff" }}>Assistant</Text>
          </View>
          <CloudGate
            tone="dark"
            feature="the assistant"
            description="The AI assistant is a cloud feature. Create a free account to ask about your medications and get answers."
          />
        </SafeAreaView>
      </ForestBackground>
    );
  }

  // Signed in but unverified — the server won't answer until the email is
  // confirmed, so explain that up front instead of failing per message.
  if (user?.kind === "cloud" && !user.emailVerified) {
    return (
      <ForestBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <View style={{ paddingHorizontal: 24, paddingTop: 6, alignItems: "center" }}>
            <Text style={{ fontFamily: font.serif, fontSize: 26, color: "#fff" }}>Assistant</Text>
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
          {/* Header — hamburger opens previous chats */}
          <View style={{ paddingHorizontal: 24, paddingTop: 6, paddingBottom: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
              <Pressable
                onPress={() => setHistoryOpen(true)}
                hitSlop={10}
                style={({ pressed }) => ({
                  position: "absolute",
                  left: 0,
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
              <Text style={{ fontFamily: font.serif, fontSize: 26, color: "#fff" }}>Assistant</Text>
            </View>
            <View style={{ alignItems: "center", marginTop: 8, gap: 6 }}>
              <Pill tone="glass" leftIcon={<Icon name="Info" size={12} color="#fff" />}>
                Informational only — not medical advice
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
              <View style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 14, paddingBottom: 30 }}>
                <Icon name="Sparkles" size={34} color={color.sage} />
                <Text style={{ fontFamily: font.serif, fontSize: 30, color: "#fff", textAlign: "center" }}>
                  How can I help?
                </Text>
                <Text
                  style={{
                    fontFamily: font.light,
                    fontSize: 14,
                    color: "rgba(255,255,255,0.72)",
                    textAlign: "center",
                    maxWidth: 280,
                    lineHeight: 20,
                  }}
                >
                  Ask about your medications and schedule, or simple everyday questions.
                </Text>
              </View>
            ) : (
              messages.map((m, i) => <Bubble key={i} message={m} />)
            )}
            {sending ? <TypingDots /> : null}
          </ScrollView>

          {/* Suggestions (only before the first message) */}
          {empty ? (
            <View style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 8 }}>
              {suggestionsFor(meds).map((s) => (
                <Animated.View key={s} entering={FadeInDown.duration(260)}>
                  <Pressable
                    onPress={() => send(s)}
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
                    <Icon name="Sparkles" size={14} color={color.sage} />
                    <Text style={{ fontFamily: font.regular, fontSize: 14, color: "#fff", flex: 1 }}>{s}</Text>
                    <Icon name="ChevronRight" size={16} color="rgba(255,255,255,0.5)" />
                  </Pressable>
                </Animated.View>
              ))}
            </View>
          ) : null}

          {/* Input bar — floats above the tab bar; hugs the keyboard when open */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              gap: 8,
              paddingHorizontal: 14,
              paddingBottom: kbVisible ? 10 : insets.bottom + TAB_BAR_CLEARANCE,
              paddingTop: 6,
            }}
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
                placeholderTextColor="rgba(255,255,255,0.5)"
                multiline
                style={{ fontFamily: font.regular, fontSize: 15, color: "#fff", maxHeight: 90, paddingTop: 0, paddingBottom: 0 }}
                onSubmitEditing={() => send(input)}
                returnKeyType="send"
                editable={!sending}
              />
            </View>
            <Pressable
              onPress={() => send(input)}
              disabled={!input.trim() || sending}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: input.trim() && !sending ? color.teal : "rgba(255,255,255,0.16)",
                alignItems: "center",
                justifyContent: "center",
                transform: [{ scale: pressed ? 0.92 : 1 }],
              })}
            >
              <Icon name="Send" size={19} color="#fff" strokeWidth={2.2} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>

        {/* Previous chats — slide-over panel */}
        <Modal
          visible={historyOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setHistoryOpen(false)}
        >
          <View style={{ flex: 1, flexDirection: "row" }}>
            <View
              style={{
                width: "82%",
                maxWidth: 340,
                backgroundColor: "#04342C",
                paddingTop: insets.top + 14,
                paddingBottom: insets.bottom + 16,
                paddingHorizontal: 18,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ fontFamily: font.serif, fontSize: 24, color: "#fff" }}>Your chats</Text>
                <Pressable onPress={() => setHistoryOpen(false)} hitSlop={10}>
                  <Icon name="X" size={20} color="rgba(255,255,255,0.7)" />
                </Pressable>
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
                    No previous chats yet.
                  </Text>
                ) : (
                  sessions.map((s) => {
                    const isActive = s.id === activeId;
                    return (
                      <Pressable
                        key={s.id}
                        onPress={() => openSession(s)}
                        style={({ pressed }) => ({
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                          paddingVertical: 11,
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
                        <Pressable onPress={() => removeSession(s.id)} hitSlop={8}>
                          <Icon name="Trash2" size={15} color="rgba(255,255,255,0.45)" />
                        </Pressable>
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
            </View>
            <Pressable
              style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }}
              onPress={() => setHistoryOpen(false)}
            />
          </View>
        </Modal>
      </SafeAreaView>
    </ForestBackground>
  );
}
