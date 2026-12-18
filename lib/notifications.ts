import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { storage } from "../src/utils/storage";
import type { RawMed } from "./store/types";

const NOTIF_MAP_KEY = "notif-ids";
const PREF_KEY = "prefs.notifications";
const BETA_NOTICE_ID_KEY = "beta-notice-id";
const BETA_NOTICE_CHANNEL = "updates";

// medId -> list of scheduled notification ids (one per dose time).
type NotifMap = Record<string, string[]>;

// Tolerate the previous shape (medId -> single id string) when reading.
function idsFor(entry: string[] | string | undefined): string[] {
  if (Array.isArray(entry)) return entry;
  return entry ? [entry] : [];
}

export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function getPermissionStatus(): Promise<Notifications.PermissionStatus> {
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

export async function requestPermissions(): Promise<boolean> {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;
  const { status } = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowSound: true,
      allowBadge: false,
    },
  });
  return status === "granted";
}

export async function isRemindersEnabled(): Promise<boolean> {
  return storage.get<boolean>(PREF_KEY, true);
}

export async function setRemindersEnabled(enabled: boolean): Promise<void> {
  await storage.set<boolean>(PREF_KEY, enabled);
}

function parseHHmm(hhmm: string): { hour: number; minute: number } | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return { hour: h, minute: m };
}

async function readMap(): Promise<NotifMap> {
  return storage.get<NotifMap>(NOTIF_MAP_KEY, {});
}

async function writeMap(next: NotifMap): Promise<void> {
  await storage.set(NOTIF_MAP_KEY, next);
}

export async function scheduleMedReminder(
  med: Pick<RawMed, "id" | "name" | "dosage" | "timeHHmm" | "times" | "notify">
): Promise<string[] | null> {
  if (med.notify === false) {
    await cancelMedReminder(med.id);
    return null;
  }

  // One reminder per dose time (fall back to the single primary time).
  const rawTimes = med.times?.length ? med.times : [med.timeHHmm];
  const parsed = rawTimes.map(parseHHmm).filter((t): t is { hour: number; minute: number } => !!t);
  if (!parsed.length) return null;

  await cancelMedReminder(med.id);

  const enabled = await isRemindersEnabled();
  if (!enabled) return null;

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return null;

  try {
    const ids: string[] = [];
    for (const t of parsed) {
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: "Time for your medication",
          body: `${med.name} · ${med.dosage}`,
          data: { medId: med.id },
          sound: "default",
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: t.hour,
          minute: t.minute,
        },
      });
      ids.push(id);
    }

    const map = await readMap();
    await writeMap({ ...map, [med.id]: ids });
    return ids;
  } catch (err) {
    if (__DEV__) console.warn("[notifications] schedule failed", err);
    return null;
  }
}

export async function cancelMedReminder(medId: string): Promise<void> {
  const map = await readMap();
  const ids = idsFor(map[medId]);
  if (!ids.length) return;
  for (const id of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      /* ignore */
    }
  }
  const { [medId]: _drop, ...rest } = map;
  await writeMap(rest);
}

export async function cancelAllReminders(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    /* ignore */
  }
  await writeMap({});
  // The global cancel above also wipes the weekly beta notice — restore it so
  // it survives medication reschedules and the reminders on/off toggle.
  await scheduleBetaNotice();
}

// ---- Beta preview notice ----
// A weekly heads-up that the app is in beta and that AI chat / label scanning
// carry per-account limits, while everything else works normally. Independent
// of medication reminders (has its own id + channel) and idempotent, so app
// launches never stack duplicates. No-op without notification permission.
// Remove the call sites (or call cancelBetaNotice) when the beta ends.
export async function scheduleBetaNotice(): Promise<void> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return;

  const priorId = await storage.get<string | null>(BETA_NOTICE_ID_KEY, null);
  if (priorId) {
    try {
      await Notifications.cancelScheduledNotificationAsync(priorId);
    } catch {
      /* ignore */
    }
  }

  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: "SimpliCare is in beta",
        body:
          "Your reminders and tracking work as normal. During the beta, AI chat and " +
          "label scanning have per-account limits. Thanks for helping us test!",
        data: { kind: "beta-notice" },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: 2, // Monday (1 = Sunday)
        hour: 10,
        minute: 0,
        channelId: BETA_NOTICE_CHANNEL,
      },
    });
    await storage.set<string>(BETA_NOTICE_ID_KEY, id);
  } catch (err) {
    if (__DEV__) console.warn("[notifications] beta notice schedule failed", err);
  }
}

export async function cancelBetaNotice(): Promise<void> {
  const priorId = await storage.get<string | null>(BETA_NOTICE_ID_KEY, null);
  if (priorId) {
    try {
      await Notifications.cancelScheduledNotificationAsync(priorId);
    } catch {
      /* ignore */
    }
  }
  await storage.set<string | null>(BETA_NOTICE_ID_KEY, null);
}

export async function rescheduleAllReminders(meds: RawMed[]): Promise<void> {
  await cancelAllReminders();
  const enabled = await isRemindersEnabled();
  if (!enabled) return;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return;
  for (const med of meds) {
    await scheduleMedReminder(med);
  }
}

// iOS lets you set categories for richer notifications; not used yet but exported
// so we can attach actions ("Mark taken" / "Snooze 10 min") later without touching
// every call site.
export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("reminders", {
    name: "Medication reminders",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
    vibrationPattern: [0, 250, 250, 250],
  });
  // Lower-importance channel for app/beta updates so users can mute these
  // separately from their medication reminders.
  await Notifications.setNotificationChannelAsync(BETA_NOTICE_CHANNEL, {
    name: "App updates",
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: "default",
  });
}
