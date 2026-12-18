import * as FileSystem from "expo-file-system/legacy";
import { ID, Permission, Role } from "react-native-appwrite";
import { storage as kv } from "../src/utils/storage";
import { account, config, storage as awStorage } from "./appwrite";
import type { AppUser } from "./auth-context";

const LOCAL_PHOTO_KEY = "prefs.profile-photo";
const LOCAL_PHOTO_FILENAME = "profile-photo-local.jpg";
const PHOTO_PREF_KEY = "photoFileId";

type Prefs = { photoFileId?: string };

// ---------- Local mode ----------

async function persistLocal(srcUri: string): Promise<string> {
  const dest = `${FileSystem.documentDirectory ?? ""}${LOCAL_PHOTO_FILENAME}`;
  try {
    await FileSystem.deleteAsync(dest, { idempotent: true });
  } catch {
    /* ignore */
  }
  await FileSystem.copyAsync({ from: srcUri, to: dest });
  return dest;
}

export async function clearLocalProfilePhoto(): Promise<void> {
  try {
    const dest = `${FileSystem.documentDirectory ?? ""}${LOCAL_PHOTO_FILENAME}`;
    await FileSystem.deleteAsync(dest, { idempotent: true });
  } catch {
    /* ignore */
  }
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

function guessMime(uri: string): string {
  const lower = uri.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".heic") || lower.endsWith(".heif")) return "image/heic";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

async function deleteCloudFile(fileId: string): Promise<void> {
  if (!config.buckets.photos) return;
  try {
    await awStorage.deleteFile(config.buckets.photos, fileId);
  } catch {
    /* file may already be gone; ignore */
  }
}

async function readCloudPhotoPrefs(): Promise<string | null> {
  try {
    const prefs = (await account.getPrefs()) as Prefs;
    return prefs?.photoFileId ?? null;
  } catch {
    return null;
  }
}

async function setCloudPhotoPref(fileId: string | null): Promise<void> {
  const prefs = ((await account.getPrefs()) as Prefs) ?? {};
  const next: Prefs = { ...prefs };
  if (fileId) next.photoFileId = fileId;
  else delete next.photoFileId;
  await account.updatePrefs(next);
}

function buildPhotoUrl(fileId: string): string {
  // getFileView returns a URL object on newer SDKs and a string on older.
  // Coerce to string and let the Image component fetch it.
  const v = awStorage.getFileView(config.buckets.photos, fileId);
  return typeof v === "string" ? v : (v as { href?: string; toString(): string }).href ?? v.toString();
}

// ---------- Public API ----------

export async function loadProfilePhoto(user: AppUser): Promise<string | null> {
  if (user.kind === "local") {
    return kv.get<string | null>(LOCAL_PHOTO_KEY, null);
  }
  if (!config.buckets.photos) return null;
  const fileId = await readCloudPhotoPrefs();
  if (!fileId) return null;
  return buildPhotoUrl(fileId);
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

  // Always remove the previous file first, even when uploading a new one,
  // so we don't accumulate orphaned files in Storage.
  const previousFileId = await readCloudPhotoPrefs();
  if (previousFileId) {
    await deleteCloudFile(previousFileId);
  }

  if (srcUri === null) {
    await setCloudPhotoPref(null);
    return null;
  }

  const size = await getFileSize(srcUri);
  const fileInput = {
    uri: srcUri,
    name: `photo-${Date.now()}.jpg`,
    type: guessMime(srcUri),
    size,
  };

  const created = await awStorage.createFile(
    config.buckets.photos,
    ID.unique(),
    fileInput as unknown as Parameters<typeof awStorage.createFile>[2],
    [
      Permission.read(Role.any()),
      Permission.update(Role.user(user.id)),
      Permission.delete(Role.user(user.id)),
    ]
  );
  await setCloudPhotoPref(created.$id);
  return buildPhotoUrl(created.$id);
}
