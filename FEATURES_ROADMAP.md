# SimpliCare — Feature Roadmap (draft)

Candidate features, grouped by area and roughly prioritized. Nothing here is
committed scope yet; each item notes how it fits the product rules:
local-first, encrypt sensitive data at rest, no analytics by default, and an AI
that stays grounded and never diagnoses or prescribes.

Effort: **S** = a day or two · **M** = about a week · **L** = multi-week.

---

## Tier 1 — Next up (high value, builds on what exists)

| Feature | Why | Effort | Notes |
|---|---|---|---|
| **Actionable notifications** — "Mark taken" / "Snooze 10 min" buttons on the reminder | Most doses get logged from the notification, not the app | M | `lib/notifications.ts` already anticipates categories; works offline and in guest mode |
| **Missed-dose follow-up** — one gentle re-nudge if a dose isn't checked off after N minutes | Single reminders are easy to swipe away | S | Per-med toggle; cancelled when the dose is marked taken |
| **More schedule types** — specific weekdays (Mon/Wed/Fri), weekly, monthly, cyclic (e.g. 21 on / 7 off) | "Every N days" doesn't cover common regimens | M | Replace the free-text "custom" frequency with structured rules the reminders can actually schedule |
| **As-needed (PRN) meds** — log a dose on demand, with minimum gap and daily max | Pain relievers, inhalers, etc. don't fit fixed times | M | No reminders; show "next allowed at…" |
| **Start / end dates** — fixed courses (e.g. 10-day antibiotics) | Courses currently never end | S | Auto-stop reminders; archive instead of delete |
| **Real streaks & honest stats** — consecutive fully-on-track days; per-med adherence % | Current "streak" counts days this week | S | Also fixes the lenient 50% "taken" rule on Home |
| **Backfill / edit dose history** — mark yesterday's dose taken late | People forget to tap, then the stats are wrong | S | Record actual time taken |
| **Encrypt guest data at rest** | Hard rule; guest data is plain AsyncStorage today | M | Key in Keychain / Keystore (`expo-secure-store`); in progress |
| **App lock** — Face ID / Touch ID / passcode | Health data on a shared or borrowed phone | S | `expo-local-authentication`; optional |
| **Private notification text** — "Time for your medication" without the med name on the lock screen | Med names visible on the lock screen are a privacy leak | S | Setting, default private; in progress |

## Tier 2 — Strong differentiators

| Feature | Why | Effort | Notes |
|---|---|---|---|
| **Refill tracking** — pill count, low-supply alert, Rx number and pharmacy phone | Running out is a top cause of missed doses | M | Count decrements when a dose is marked taken |
| **Doctor-visit report** — export adherence + med list as PDF/CSV | Useful at appointments; builds trust | M | Generated on device; share sheet |
| **Grounded drug info cards** — official label info per med (uses, how to take, common side effects) | Satisfies the "source-grounded" rule better than free-form AI | M | Pull from public sources (DailyMed / openFDA); cite the source in-app |
| **Interaction check** — flag known interactions between the user's meds | High value, clearly scoped | L | Must cite source data and say "talk to your pharmacist"; no dosing advice |
| **AI answers with citations** — the assistant quotes the label source it used | Keeps the assistant inside the "grounded, no diagnosis" rule | M | Feed DailyMed/openFDA excerpts into the `chat` function context |
| **Normalize scanned names** — match scan results to a standard drug list (RxNorm) | Fewer typos; enables info cards and interaction checks | M | Confirm with the user before saving |
| **On-device label scan for guests** — Apple Vision / ML Kit text recognition | Scanning is account-only today, which conflicts with local-first | M | Cloud AI stays as the higher-accuracy path for accounts |
| **Pill photo / appearance** — color, shape, imprint, optional photo | Helps confirm "is this the right pill?" | S | Stored locally (encrypted) or in the user's own bucket |

## Tier 3 — Platform reach

| Feature | Why | Effort | Notes |
|---|---|---|---|
| **Home & Lock Screen widgets** — next dose, today's progress, tap to mark taken | Glanceable, reduces app opens | M | iOS WidgetKit + Android App Widget; needs a config plugin |
| **Live Activity / ongoing notification** for the next dose window | Always visible when a dose is due | M | iOS ActivityKit |
| **Apple Watch / Wear OS** — reminder + mark taken from the wrist | Many users never pull out the phone | L | Can start with notification actions only |
| **Siri / Shortcuts / Google Assistant** — "Did I take my meds today?" "Mark my 8am dose taken" | Hands-free use | M | App Intents |
| **Apple Health / Health Connect** — read/write medication logs | Lets users see their data in one place | L | Opt-in only; no data leaves the device unless the user enables it |
| **Time-zone travel mode** — keep reminders on home time, or shift to local time | Reminders drift when traveling | S | Prompt when the device time zone changes |

## Tier 4 — Caregivers & family

| Feature | Why | Effort | Notes |
|---|---|---|---|
| **Multiple profiles on one device** — e.g. a parent, a child, a pet | Caregivers manage more than one person | M | Profile switcher; separate reminders per profile |
| **Caregiver sharing** — invite someone to view adherence and get missed-dose alerts | Named audience in the landing brief | L | Appwrite Teams; explicit consent, revocable, per-profile |
| **End-to-end encrypted sync** | Strongest privacy story for cloud mode | L | Client-side encryption before upload; affects server-side AI features |

## Tier 5 — Accessibility & reach

| Feature | Why | Effort | Notes |
|---|---|---|---|
| **Large-text / simple mode** — bigger targets, fewer screens | Older users are a core audience | M | Respect Dynamic Type everywhere first |
| **VoiceOver / TalkBack pass** | Required for a health app | S | Labels and roles on every control |
| **Translations** (start with Spanish) | Broader reach | M | Externalize strings; AI replies in the user's language |
| **Voice input** for the assistant and for adding a med | Easier for low-vision or low-dexterity users | M | On-device speech recognition |

## Tier 6 — Data ownership

| Feature | Why | Effort | Notes |
|---|---|---|---|
| **Export / import everything** (JSON) | "Your data is yours"; moving between devices in guest mode | S | Encrypted file option |
| **Encrypted guest backup** to iCloud Drive / Google Drive | Guests lose everything if the phone is lost | M | User-held passphrase |
| **Account data download** (in-app) | Privacy expectation alongside in-app deletion | S | Server function returns the user's records |

---

## Enablers (not user-facing, but unblock the above)

- **Automated tests** for schedule and date logic (`src/utils/time.ts`, `lib/api/medications.ts`, `lib/notifications.ts`, `lib/migration.ts`).
- **CI**: typecheck, lint and tests on every push; EAS build on tags.
- **Opt-in crash reporting** (off by default, to respect the no-analytics rule).
- **Over-the-air updates** (EAS Update) for quick JS fixes after store release.
- **Paid tier hook**: `resolveLimits()` in the functions' rate limiter is already the extension point for higher AI limits.

## Out of scope (by design)

- Diagnosis, symptom interpretation or dose recommendations from the AI.
- Ads, cross-app tracking, or analytics on by default.
- Features that require an account for core tracking or reminders.
