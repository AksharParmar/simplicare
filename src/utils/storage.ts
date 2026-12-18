// Thin typed wrapper around AsyncStorage (namespaced 'simplicare:'), with every
// value encrypted at rest.
//
// Values are sealed with XChaCha20-Poly1305 under a random 256-bit key that is
// generated on first launch and kept in the platform keystore (iOS Keychain /
// Android Keystore via expo-secure-store) — never next to the data. A copied
// AsyncStorage database or device backup is unreadable without that key.
//
// Web has no keystore: the key sits in localStorage beside the data, so on web
// this is obfuscation, not real protection. Web isn't a shipping target.
//
// Values written before encryption existed are plain JSON. They're read as-is
// and every plaintext key is re-encrypted in place the first time storage is
// used, so nothing sensitive stays in the clear after an upgrade.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { bytesToUtf8, utf8ToBytes } from "@noble/ciphers/utils.js";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const PREFIX = "simplicare:";
const ENVELOPE = "enc1:";
const KEY_NAME = "simplicare.storage-key.v1";
const NONCE_BYTES = 24;

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x2000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x2000));
  }
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// AFTER_FIRST_UNLOCK so reminders/background work can still read storage
// while the phone is locked. Not *_THIS_DEVICE_ONLY, so an encrypted iCloud /
// iTunes backup restores the key along with the data.
const SECURE_OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

async function readKey(): Promise<string | null> {
  if (Platform.OS === "web") return globalThis.localStorage?.getItem(KEY_NAME) ?? null;
  return SecureStore.getItemAsync(KEY_NAME, SECURE_OPTS);
}

async function writeKey(value: string): Promise<void> {
  if (Platform.OS === "web") {
    globalThis.localStorage?.setItem(KEY_NAME, value);
    return;
  }
  await SecureStore.setItemAsync(KEY_NAME, value, SECURE_OPTS);
}

async function loadOrCreateKey(): Promise<Uint8Array> {
  // A *thrown* read (e.g. keystore temporarily unavailable) must propagate:
  // generating a fresh key here would orphan everything already stored.
  const existing = await readKey();
  if (existing) return fromBase64(existing);
  const key = Crypto.getRandomBytes(32);
  await writeKey(toBase64(key));
  return key;
}

function seal(key: Uint8Array, plaintext: string): string {
  const nonce = Crypto.getRandomBytes(NONCE_BYTES);
  const ct = xchacha20poly1305(key, nonce).encrypt(utf8ToBytes(plaintext));
  const packed = new Uint8Array(nonce.length + ct.length);
  packed.set(nonce);
  packed.set(ct, nonce.length);
  return ENVELOPE + toBase64(packed);
}

function open(key: Uint8Array, stored: string): string {
  const packed = fromBase64(stored.slice(ENVELOPE.length));
  const nonce = packed.subarray(0, NONCE_BYTES);
  return bytesToUtf8(xchacha20poly1305(key, nonce).decrypt(packed.subarray(NONCE_BYTES)));
}

// Encrypt any values still stored as plaintext from before this wrapper.
async function encryptLegacyValues(key: Uint8Array): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
  if (!keys.length) return;
  const pairs = await AsyncStorage.multiGet(keys);
  const updates: [string, string][] = [];
  for (const [k, v] of pairs) {
    if (v != null && !v.startsWith(ENVELOPE)) updates.push([k, seal(key, v)]);
  }
  if (updates.length) await AsyncStorage.multiSet(updates);
}

let ready: Promise<Uint8Array> | null = null;

function getKey(): Promise<Uint8Array> {
  if (!ready) {
    ready = (async () => {
      const key = await loadOrCreateKey();
      await encryptLegacyValues(key).catch(() => {
        /* retried value-by-value on later writes */
      });
      return key;
    })();
    // Don't cache a failure — try the keystore again next time.
    ready.catch(() => {
      ready = null;
    });
  }
  return ready;
}

export const storage = {
  async get<T>(key: string, fallback: T): Promise<T> {
    try {
      // Resolving the key first also runs the one-time plaintext migration.
      const secret = await getKey().catch(() => null);
      const raw = await AsyncStorage.getItem(PREFIX + key);
      if (raw == null) return fallback;
      if (!raw.startsWith(ENVELOPE)) return JSON.parse(raw) as T;
      if (!secret) return fallback;
      return JSON.parse(open(secret, raw)) as T;
    } catch {
      return fallback;
    }
  },
  async set<T>(key: string, value: T): Promise<void> {
    try {
      const sealed = seal(await getKey(), JSON.stringify(value));
      await AsyncStorage.setItem(PREFIX + key, sealed);
    } catch {
      /* ignore */
    }
  },
};
