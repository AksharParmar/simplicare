// Node loader for the test scripts: resolves extensionless relative imports
// the way Metro does, and swaps the native modules storage.ts needs (and the
// functions' Appwrite SDK) for in-memory fakes. Use with: node --import ./scripts/test-loader.mjs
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
  // The functions' server SDK. Calls made at the same time share one trip, so
  // server.trips counts only the calls that had to wait for one another.
  "node-appwrite": `
    export const server = { docs: new Map(), calls: [], trips: 0, verified: true, fail: () => null, slow: () => false };
    let waiting = [];
    const call = (name, run) => new Promise((resolve, reject) => {
      server.calls.push(name);
      if (!waiting.length) setImmediate(() => {
        const now = waiting;
        waiting = [];
        server.trips++;
        for (const answer of now) answer();
      });
      const answer = () => {
        const e = server.fail(name);
        try { if (e) throw e; resolve(run()); } catch (err) { reject(err); }
      };
      waiting.push(() => { if (server.slow(name)) setTimeout(answer, 5); else answer(); });
    });
    const error = (code) => Object.assign(new Error("error " + code), { code });
    const found = (id) => { if (!server.docs.has(id)) throw error(404); return server.docs.get(id); };
    export class Client { setEndpoint() { return this; } setProject() { return this; } setKey() { return this; } }
    export class Users { get(id) { return call("user", () => ({ $id: id, emailVerification: server.verified })); } }
    export class Databases {
      getDocument(db, col, id) { return call("get " + id, () => ({ ...found(id) })); }
      createDocument(db, col, id, data) {
        return call("create " + id, () => { if (server.docs.has(id)) throw error(409); server.docs.set(id, { ...data }); });
      }
      updateDocument(db, col, id, data) { return call("update " + id, () => { Object.assign(found(id), data); }); }
      deleteDocument(db, col, id) { return call("delete " + id, () => { found(id); server.docs.delete(id); }); }
    }
    export class Storage {}
    export const Query = {};`,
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
