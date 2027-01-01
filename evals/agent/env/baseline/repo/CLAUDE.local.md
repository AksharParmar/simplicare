# SimpliCare notes

Working notes for coding agents. Made up for the eval: it stands in for the
kind of hand-written notes agents had before this project had a CLAUDE.md,
including the parts that had gone out of date.

## What it is

A medication reminder app for iOS and Android. People add what they take, get
reminded, check doses off and see how they are doing. It works fully without an
account; signing in adds sync.

## Stack

- Expo SDK 54, React Native 0.81, React 19.1, TypeScript, expo-router
- Appwrite for accounts, data and two server functions
- React Query for server state, AsyncStorage / SecureStore on the device

## Rules

- Local first. Guest mode must keep working with no network and no account.
- Encrypt health data at rest. No analytics.
- The assistant never diagnoses or prescribes, and cites its sources.
- Don't rename app identifiers (bundle id, package, scheme).
- Don't add features nobody asked for.

## Working on it

- `npm install`, then `npx expo start`.
- It needs a dev build (`npx expo run:ios` / `run:android`), not Expo Go,
  because of native modules.
- There are no automated tests. Check your work with `npx tsc --noEmit` and
  `npx expo lint`.
