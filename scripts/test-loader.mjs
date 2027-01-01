// Node loader for the test scripts: resolves extensionless relative imports
// the way Metro does, and swaps the native modules storage.ts needs for
// in-memory fakes. Use with: node --import ./scripts/test-loader.mjs
import { register } from "node:module";

const fakes = {
  "@react-native-async-storage/async-storage": `
    export const disk = new Map();
    export default {
      async getItem(k) { return disk.has(k) ? disk.get(k) : null; },
      async setItem(k, v) { disk.set(k, v); },
      async removeItem(k) { disk.delete(k); },
      async getAllKeys() { return [...disk.keys()]; },
      async multiGet(ks) { return ks.map((k) => [k, disk.has(k) ? disk.get(k) : null]); },
      async multiSet(ps) { for (const [k, v] of ps) disk.set(k, v); },
    };`,
  "expo-secure-store": `
    const vault = new Map();
    export const AFTER_FIRST_UNLOCK = 0;
    export async function getItemAsync(k) { return vault.get(k) ?? null; }
    export async function setItemAsync(k, v) { vault.set(k, v); }`,
  "expo-crypto": `
    import { randomBytes } from "node:crypto";
    export function getRandomBytes(n) { return new Uint8Array(randomBytes(n)); }`,
  "react-native": `export const Platform = { OS: "ios" };`,
};

register(
  "data:text/javascript," +
    encodeURIComponent(`
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
const fakes = ${JSON.stringify(fakes)};
export async function resolve(spec, ctx, next) {
  if (spec in fakes) return { url: "fake:" + spec, shortCircuit: true };
  if ((spec.startsWith(".") || spec.startsWith("/")) && !/\\.[mc]?[jt]sx?$/.test(spec)) {
    for (const ext of [".ts", ".tsx", "/index.ts"]) {
      const url = new URL(spec + ext, ctx.parentURL);
      if (existsSync(fileURLToPath(url))) return next(url.href, ctx);
    }
  }
  return next(spec, ctx);
}
export async function load(url, ctx, next) {
  if (url.startsWith("fake:")) return { format: "module", source: fakes[url.slice(5)], shortCircuit: true };
  return next(url, ctx);
}`)
);
