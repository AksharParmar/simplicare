# Google Play submission kit — Simplicare

Everything to copy-paste into Play Console, in the order the dashboard asks for it.
Assets live in `store-assets/`. The AAB comes from EAS (production profile).

---

## 1. Create the app

Play Console → **Create app**
- App name: **Simplicare**
- Default language: English (United States)
- App or game: **App** · Free or paid: **Free**
- Declarations: accept both checkboxes.

## 2. Store listing (Grow → Store presence → Main store listing)

**App name (30 chars max):**
```
Simplicare — Meds & Reminders
```
(or just `Simplicare`)

**Short description (80 chars max):**
```
Your health, simplified. Medication reminders, tracking, and an AI assistant.
```

**Full description (4000 chars max):**
```
Your health, simplified.

Simplicare keeps every dose, every day, in one calm place. Add your
medications in seconds, get a gentle reminder at each scheduled time, and
watch your adherence streak grow.

WHY SIMPLICARE

• Beautiful, calm design — no clutter, no clinical coldness
• Fast to set up — add a medication manually or scan the prescription label
• Private by default — use it with no account at all, entirely on your device

WHAT YOU GET

💊 Medication schedule
Add each medication with dosage, frequency, and one or more daily times.
Flexible schedules supported — daily, multiple times a day, or every few days.

🔔 Smart reminders
A local notification at every scheduled dose time, so you never miss one.

📅 Adherence tracking
Tap to mark doses taken, see your week at a glance, and keep your streak
alive. Calendar and stats views show your history your way.

✨ SimpliCare AI assistant
Ask about your medications and schedule in plain language — "What do I take
this morning?", "What is this medication typically used for?" The assistant
knows your med list and answers instantly. Informational only — not medical
advice.

📷 Label scanning
Point your camera at a prescription label and Simplicare fills in the
details for you.

☁️ Optional cloud sync
Start locally with no account, then create a free account any time to back
up your data and use Simplicare across devices. Your local data migrates
automatically.

🔒 Privacy first
Local mode keeps everything on your device. Cloud data is scoped to your
account only, and you can delete your account — and all of its data — right
from the app.

Simplicare is currently in free beta. Fair-usage limits apply to AI features.

Simplicare is an organizational tool and does not provide medical advice,
diagnosis, or treatment. Always consult your healthcare provider.

Support: support@simplicare.com
```

**Graphics:**
| Asset | File | Spec |
|---|---|---|
| App icon | `store-assets/icon-512.png` | 512×512 PNG |
| Feature graphic | `store-assets/feature-graphic.png` | 1024×500 PNG |
| Phone screenshots | `store-assets/screenshots/01…06.png` | 1080×2400, upload all 6 |

**Category & contact (Store settings):**
- App category: **Medical** (or Health & Fitness — Medical fits a med tracker best)
- Email: **support@simplicare.com**
- External marketing: off (for now)

## 3. Privacy policy (Policy → App content → Privacy policy)

**Privacy policy URL (live):** `https://simplicare-landing-site.vercel.app/privacy`
**Account deletion URL (for Data Safety):** `https://simplicare-landing-site.vercel.app/privacy#delete-account`

(Deployed from the landing-site project's `public/privacy.html`; regenerate from
`privacy-policy.md` and `vercel deploy --prod` when the policy changes.)

## 4. App content declarations (Policy → App content)

Work top-to-bottom; here are the answers:

**Ads:** No, the app does not contain ads.

**App access:** "All or some functionality is restricted" → provide access instructions:
```
Guest mode requires no login. To review cloud features (AI assistant, sync):
create an account with any email in-app, or use the reviewer account —
email: akshar1869+playtest@gmail.com  password: SimpliTest2026
```

**Content ratings (IARC questionnaire):**
- Category: Utility / Productivity / Other
- Violence, sexuality, profanity, drugs-glamorization, gambling: **No** to all
  (referencing the user's own prescription meds is not "drug use" content)
- Interacts online: Yes (cloud accounts / AI). Shares user-provided info: No.
- Expected rating: Everyone / PEGI 3.

**Target audience:** 18 and over (simplest; avoids child-safety requirements).
Not appealing to children.

**News app:** No.  **COVID-19 tracing/status:** No.

**Data safety** (the long one — answers below):
- Does your app collect or share user data? **Yes** (cloud accounts).
- Data types collected:
  - **Personal info → Email address**: collected, required for account creation,
    app functionality, not shared, encrypted in transit, deletable.
  - **Personal info → Name**: collected (display name), optional, app
    functionality, not shared, encrypted in transit, deletable.
  - **Health & fitness → Health info**: collected (medication names, doses,
    schedules, adherence history), optional (guest mode keeps it on-device),
    app functionality, **not shared**, encrypted in transit, deletable.
  - **Photos** (only if user sets a profile photo): optional, app functionality,
    not shared, deletable.
- Is all collected data encrypted in transit? **Yes** (HTTPS to Appwrite).
- Do you provide a way to request deletion? **Yes** — in-app
  (Settings → Account & security → Delete account) + web link (host a small
  page or reuse the privacy policy's deletion section URL/anchor).

**Government apps / Financial features:** No.
**Health apps declaration:** it's a general wellness / medication-management app;
not a regulated medical device; no health research.

**Account deletion URL:** required because the app supports account creation.
Use: `https://simplicare-landing-site.vercel.app/privacy#delete-account`
(documents the in-app deletion path and support@simplicare.com as fallback).

## 5. Upload the build (Release → Testing → Internal testing)

1. **Create new release**.
2. First upload: accept **Play App Signing** enrollment (Google keeps the
   signing key; EAS keeps the upload key — standard).
3. Upload the `.aab` from the EAS build page (production profile).
4. Release name: `1.0.0 (2)` (auto-filled). Release notes:
   ```
   First beta: medication schedule, reminders, adherence streaks,
   label scanning, and the SimpliCare AI assistant.
   ```
5. Add testers: Internal testing → Testers tab → create an email list with
   your own Gmail → save → copy the **opt-in link**, open it on a phone,
   accept, install from Play.

## 6. Closed testing (the 14-day requirement)

Personal accounts created after Nov 2023 must run a closed test before
production access:
1. Promote the internal release to **Closed testing** (create "Beta" track).
2. Add ~12+ testers (email list or Google Group). Each must **opt in via the
   link and install**.
3. Keep them opted in for **14 consecutive days**.
4. Then Play Console unlocks **"Apply for production"** — answer the short
   questionnaire about your testing.

## 7. Production

Promote the tested release to Production → submit for review (first review
typically 1–7 days) → live.

**Every future update:** bump `expo.android.versionCode` (EAS auto-increments)
→ `npx eas-cli build -p android --profile production` → upload to a track.

---

## Quick status checklist

- [x] Production AAB building on EAS (version 1.0.0, code 2)
- [x] Store icon, feature graphic, 6 screenshots in `store-assets/`
- [x] Listing copy (this file)
- [x] Privacy policy complete — effective July 21 2026, Pennsylvania governing law
- [x] Privacy policy live at https://simplicare-landing-site.vercel.app/privacy
- [ ] Play Console: app created, listing filled, declarations done
- [ ] AAB uploaded to Internal testing
- [ ] Closed test running (12+ testers, 14 days)
