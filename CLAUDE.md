# SimpliCare

A medication reminder app for iOS and Android: Expo, React Native, TypeScript
and expo-router, with Appwrite behind it. It works fully without an account.
[README.md](README.md) has the structure, the architecture and the backend.

Notes go out of date, this repo's included. Read versions from `package.json`
before you rely on one or write one down. Where a note and the code disagree,
the code is right.

## Other people's work

The owner and other agents often work in this same folder, so `git status` may
show changes that aren't yours.

- Leave them exactly where they are. Don't run `git stash`, `git reset --hard`,
  `git clean`, or `git checkout` / `git restore` on files, even to put things
  back a moment later: someone may be editing them right now.
- To find out whether a problem was there before you, look at the committed
  version instead. For lint:
  `git show "HEAD:<file>" | npx eslint --stdin --stdin-filename "<file>"`.
- Errors in files you didn't change aren't yours to fix. Mention them.
- Commit only when asked, and only your own work. Add files by name, never with
  `git add -A`, `git add .` or `git commit -a`. If a file also holds someone
  else's edits, stage just your lines (`git apply --cached` with a small patch).

## Making a change

- Fix the cause everywhere. Before you finish, search for the same code or the
  same words in other screens and fix those too, or say where you left one.
- Keep every feature. Making something simpler means grouping, shortening or
  moving things, and all of it stays within reach. Ask before you remove
  anything large.
- Words people read (the app, the store listing, docs) are plain and short, with
  no em or en dashes. Only say what the app really does: check the code first.

## Before you say it's done

```bash
npx tsc --noEmit
npm test            # reminder planning, dose times, storage on the device
npx expo lint       # app and src only; for other files, npx eslint "<file>"
```

If you change something the tests cover, update them. In your answer, say what
you ran and what came out.

## Sharing this Mac

Several agents often build and test here at once, so keep heavy work small and
stop any emulator or simulator you started.

- **New worktree:** run `npm run setup:worktree` to get the packages. Don't copy
  `node_modules` with `cp`, which is slower than a clean `npm ci`.
- **Android dev build:** run `npx expo run:android --device <emulator name>`, not
  `./gradlew`. It reuses the last build when nothing native changed.
- **Android emulator without a window:** start it with `-no-window -gpu host`.
  Without `-gpu host`, scrolling takes 6 to 8 cores instead of about half of one.
- **Does it bundle?** This takes 2 s instead of 11:
  `npx expo export --platform ios --no-bytecode --no-minify --output-dir <temp folder>`.
  Before a release, run the full export, because this one skips Hermes and
  minifying.
- **Tapping in an iOS simulator:** after launching the app, repeat
  `axe describe-ui --udid <id>` until the label you need appears, wait 1 s, then
  tap. Don't use `axe tap --wait-timeout` right after launch: it reports success,
  but the app ignores the tap.

## Trying it on a phone

The app runs in Expo Go; only switching the app icon needs a dev build. Started
by an agent, Expo prints no QR code and no address, so the owner has nothing to
open unless you give it to them:

1. Run `npx expo start --go` in the background and wait for its port.
2. Get this Mac's address with `ipconfig getifaddr en0`.
3. Give them `exp://<address>:<port>`, to open on a phone on the same Wi-Fi.

Leave it running, and don't stop a server you didn't start.
