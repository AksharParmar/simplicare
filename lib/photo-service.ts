import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";
import { ID, Permission, Role } from "react-native-appwrite";
import { storage as kv } from "../src/utils/storage";
import { account, config, storage as awStorage } from "./appwrite";
import type { AppUser } from "./auth-context";

const LOCAL_PHOTO_KEY = "prefs.profile-photo";
const LOCAL_PHOTO_PREFIX = "profile-photo-local";
const PHOTO_PREF_KEY = "photoFileId";
// Uploaded photos are re-encoded to this size. Re-encoding also drops EXIF
// metadata (GPS location, device info) the original camera file carries.
const PHOTO_MAX_PX = 512;
// Set once an older, publicly readable photo has been made owner-only.
const privatizedKey = (fileId: string) => `photo-private:${fileId}`;

type Prefs = { photoFileId?: string };

// Downscale + re-encode to a small JPEG. Returns the new file's URI.
async function normalizePhoto(srcUri: string): Promise<string> {
  const rendered = await ImageManipulator.manipulate(srcUri)
    .resize({ width: PHOTO_MAX_PX })
    .renderAsync();
  const out = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return out.uri;
}

// ---------- Local mode ----------

// A fresh filename per save: <Image> caches by URI, so overwriting one fixed
// path would keep showing the old photo.
async function persistLocal(srcUri: string): Promise<string> {
  const dest = `${FileSystem.documentDirectory ?? ""}${LOCAL_PHOTO_PREFIX}-${Date.now()}.jpg`;
  await FileSystem.copyAsync({ from: await normalizePhoto(srcUri), to: dest });
  await deleteLocalPhotoFile();
  return dest;
}

async function deleteLocalPhotoFile(): Promise<void> {
  const previous = await kv.get<string | null>(LOCAL_PHOTO_KEY, null);
  if (!previous) return;
  await FileSystem.deleteAsync(previous, { idempotent: true }).catch(() => {});
}

export async function clearLocalProfilePhoto(): Promise<void> {
  await deleteLocalPhotoFile();
  await kv.set<string | null>(LOCAL_PHOTO_KEY, null);
}

// ---------- Cloud mode ----------

async function getFileSize(uri: string): Promise<number> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && typeof (info as { size?: number }).size === "number") {
      return (info as { size: number }).size;
    }
  } catch {
    /* ignore */
  }
  return 0;
}

async function deleteCloudFile(fileId: string): Promise<void> {
  if (!config.buckets.photos) return;
  try {
    await awStorage.deleteFile(config.buckets.photos, fileId);
  } catch {
    /* file may already be gone; ignore */
  }
}

// The load now running. Home asks twice at once on a cold start (mount and
// focus), and both can use one answer. Requests have no timeout, so a load
// that has run this long counts as stuck and the next one asks for itself.
const SHARE_LOAD_MS = 10_000;
let running: { userId: string; startedAt: number; photo: Promise<string | null> } | null = null;

// Returns the file id it replaced, so the caller can delete that file. Read
// from the prefs being rewritten: if the save gets through, the id is known.
async function setCloudPhotoPref(userId: string, fileId: string | null): Promise<string | null> {
  const me = await account.get<Prefs>();
  // Someone else signed in while the photo was uploading. Going on would change
  // their preferences and delete their photo.
  if (me.$id !== userId) throw new Error("You're signed in to a different account now.");
  const prefs = me.prefs ?? {};
  const next: Prefs = { ...prefs };
  if (fileId) next.photoFileId = fileId;
  else delete next.photoFileId;
  try {
    await account.updatePrefs(next);
  } finally {
    // A load that asked before this must not answer one that starts after it.
    running = null;
  }
  return prefs.photoFileId ?? null;
}

// Cloud photos are owner-only, so they can't be shown via a plain URL. The SDK
// downloads the bytes with the user's session; we hand the Image component a
// local copy (native) or a blob URL (web).
const cachedPhotoPath = (fileId: string) =>
  `${FileSystem.cacheDirectory ?? ""}profile-photo-${fileId}.jpg`;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x2000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x2000));
  }
  return btoa(bin);
}

async function fetchCloudPhoto(fileId: string): Promise<string | null> {
  if (Platform.OS !== "web") {
    const path = cachedPhotoPath(fileId);
    const info = await FileSystem.getInfoAsync(path).catch(() => null);
    if (info?.exists) return path;
    const buf = await awStorage.getFileView({ bucketId: config.buckets.photos, fileId });
    await FileSystem.writeAsStringAsync(path, toBase64(buf), {
      encoding: FileSystem.EncodingType.Base64,
    });
    return path;
  }
  const buf = await awStorage.getFileView({ bucketId: config.buckets.photos, fileId });
  return URL.createObjectURL(new Blob([buf], { type: "image/jpeg" }));
}

async function dropCachedPhoto(fileId: string): Promise<void> {
  if (Platform.OS === "web") return;
  await FileSystem.deleteAsync(cachedPhotoPath(fileId), { idempotent: true }).catch(() => {});
}

// Photos uploaded before the privacy fix were readable by anyone with the
// link. Tighten them to owner-only the first time we load them.
async function ensurePrivate(fileId: string, userId: string): Promise<void> {
  if (await kv.get<boolean>(privatizedKey(fileId), false)) return;
  try {
    await awStorage.updateFile({
      bucketId: config.buckets.photos,
      fileId,
      permissions: ownerPerms(userId),
    });
    await kv.set<boolean>(privatizedKey(fileId), true);
  } catch {
    /* retried on next load */
  }
}

function ownerPerms(userId: string): string[] {
  return [
    Permission.read(Role.user(userId)),
    Permission.update(Role.user(userId)),
    Permission.delete(Role.user(userId)),
  ];
}

async function loadCloudPhoto(userId: string): Promise<string | null> {
  const prefs = (await account.getPrefs()) as Prefs;
  const fileId = prefs?.photoFileId;
  if (!fileId) return null;
  await ensurePrivate(fileId, userId);
  try {
    return await fetchCloudPhoto(fileId);
  } catch (err) {
    // The file is gone, which is an answer: there's no photo to show.
    if ((err as { code?: unknown })?.code === 404) return null;
    throw err;
  }
}

// ---------- Public API ----------

// null means this account has no photo. Throws when that couldn't be checked
// (offline, for example), so callers can keep the photo they already show.
export async function loadProfilePhoto(user: AppUser): Promise<string | null> {
  if (user.kind === "local") {
    return kv.get<string | null>(LOCAL_PHOTO_KEY, null);
  }
  if (!config.buckets.photos) return null;
  if (running?.userId === user.id && Date.now() - running.startedAt < SHARE_LOAD_MS) {
    return running.photo;
  }
  const mine = { userId: user.id, startedAt: Date.now(), photo: loadCloudPhoto(user.id) };
  running = mine;
  try {
    return await mine.photo;
  } finally {
    if (running === mine) running = null;
  }
}

export async function setProfilePhoto(
  user: AppUser,
  srcUri: string | null
): Promise<string | null> {
  if (user.kind === "local") {
    if (srcUri === null) {
      await clearLocalProfilePhoto();
      return null;
    }
    const persisted = await persistLocal(srcUri);
    await kv.set<string>(LOCAL_PHOTO_KEY, persisted);
    return persisted;
  }

  // cloud
  if (!config.buckets.photos) {
    throw new Error(
      "Photo bucket not configured. Set EXPO_PUBLIC_APPWRITE_PHOTOS_BUCKET_ID."
    );
  }

  const dropPhoto = async (fileId: string | null) => {
    if (!fileId) return;
    await deleteCloudFile(fileId);
    await dropCachedPhoto(fileId);
  };

  if (srcUri === null) {
    await dropPhoto(await setCloudPhotoPref(user.id, null));
    return null;
  }

  const normalized = await normalizePhoto(srcUri);
  const size = await getFileSize(normalized);
  const fileInput = {
    uri: normalized,
    name: `photo-${Date.now()}.jpg`,
    type: "image/jpeg",
    size,
  };

  // Upload first and only then drop the old file, so a failed upload leaves
  // the current photo in place.
  const created = await awStorage.createFile(
    config.buckets.photos,
    ID.unique(),
    fileInput as unknown as Parameters<typeof awStorage.createFile>[2],
    ownerPerms(user.id)
  );
  await kv.set<boolean>(privatizedKey(created.$id), true);
  await dropPhoto(await setCloudPhotoPref(user.id, created.$id));
  return fetchCloudPhoto(created.$id);
}
