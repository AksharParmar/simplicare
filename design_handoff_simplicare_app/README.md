# Handoff: SimpliCare — Full App UI/UX (24 screens)

## Overview
This package contains everything needed to implement the **SimpliCare** medication-adherence app UI into your existing **Expo / React Native** codebase. It covers the full surface: auth & onboarding, the daily-use core (home, add, detail, edit), history & adherence, AI & scan, profile & settings, and utility states — 24 screens total, plus the brand system (logo, color, type) and a persistent floating tab bar.

The visual direction is a **hybrid of flat brand + restrained glassmorphism over a textured deep-forest background**: frosted glass cards on immersive screens (splash, onboarding, auth, modals, scan, AI), lighter flat cards on dense list screens. Typography pairs **Instrument Serif** (display) with **Inter** (UI).

## About the Design Files
The files in `design_reference/` are **design references built in HTML/React (web)** — high-fidelity prototypes that show the intended look, layout, copy, and behavior. **They are not production code to copy directly.** Your task is to **recreate these designs natively in the existing Expo / React Native app**, using its established patterns and libraries (navigation, theming, components). Where the web prototype uses a web-only technique, this README gives the React Native equivalent.

- `design_reference/gallery.html` — all 24 screens laid out together (open in a browser to see everything at once).
- `design_reference/app.html` — the clickable click-through prototype (tap through real flows). Append `#home`, `#aichat`, etc. to jump to a screen.
- `design_reference/*.jsx` — the screen source (React, web). Read these for exact structure, spacing, and copy.
- `design_reference/sc-app.css` — the token + utility stylesheet (source of truth for colors, radii, glass, type).
- `assets/` — the final logo / app-icon SVGs (outlined, font-independent).

## Fidelity
**High-fidelity (hifi).** Colors, typography, spacing, radii, and interactions are final. Recreate pixel-faithfully using your codebase's libraries. Exact values are in **Design Tokens** below and in `sc-app.css`.

---

## Target stack & library mapping

| Prototype (web) | Implement in RN with |
|---|---|
| CSS `backdrop-filter: blur()` (glass) | **`expo-blur`** `<BlurView intensity={…} tint="light"/>` (see Glass below) |
| Textured forest background | **`expo-linear-gradient`** `<LinearGradient>` + a tiled noise PNG overlay at ~6% opacity |
| `Instrument Serif` / `Inter` web fonts | **`expo-font`** + `@expo-google-fonts/instrument-serif`, `@expo-google-fonts/inter` (weights 300/400/500) |
| Lucide SVG icons (inline) | **`lucide-react-native`** (same icon names; see Iconography) |
| Web routing via hash | **`@react-navigation/native`** — native-stack for pushed screens, **custom bottom-tab** for the persistent bar |
| Time-picker wheel mock | **`@react-native-community/datetimepicker`** (native picker) |
| Reminders | **`expo-notifications`** (schedule per medication time) |
| `position: fixed` tab bar | A custom `tabBar` in `createBottomTabNavigator` (floating, see Tab bar) |
| SVG logos | **`react-native-svg`** + `react-native-svg-transformer` to import `.svg` as components |

---

## Design Tokens

Create `src/theme/tokens.ts`:

```ts
export const color = {
  // brand
  forest:   '#04342C',   // deep forest — immersive bg, text on teal, icon fills
  forest2:  '#0A4A3E',
  teal:     '#1D9E75',   // PRIMARY accent — CTAs, checkboxes, active, links
  teal2:    '#0F7251',   // deep teal — chat user bubble
  sage:     '#5DCAA5',   // secondary accent, progress, badges, accents on dark
  pale:     '#E1F5EE',   // pale teal — soft card fills, pills, empty states
  // neutrals (never pure black/white in content)
  ink:      '#1C1C1E',   // primary text + headings
  gray:     '#888780',   // secondary text, captions, timestamps
  screen:   '#F5F5F5',   // light screen background
  surface:  '#FFFFFF',   // cards, inputs, modals
  danger:   '#C0492F',   // destructive (delete) only
  // borders
  hairline: 'rgba(0,0,0,0.07)',
  inputBorder: '#D3D1C7',
};

export const radius = { input: 14, card: 22, sm: 14, pill: 999, icon: 16 };
// "sharp" variant (Tweak option): card/sm → 10 / 8

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 40 };

export const font = {
  serif: 'InstrumentSerif_400Regular',
  serifItalic: 'InstrumentSerif_400Regular_Italic',
  light: 'Inter_300Light',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',   // never heavier than 500
};

// Type scale (fontSize / lineHeight)
export const type = {
  hero:    { family: font.serif, size: 38, lineHeight: 40 }, // big screen headings
  greet:   { family: font.serif, size: 30, lineHeight: 33 }, // "Good morning, Akshar."
  h2:      { family: font.serif, size: 26, lineHeight: 29 }, // med name, screen titles
  serif20: { family: font.serif, size: 20 },                 // empty-state, next-dose name
  body:    { family: font.regular, size: 15, lineHeight: 22 },
  label:   { family: font.regular, size: 13, color: color.gray },   // field labels
  cap:     { family: font.regular, size: 12, color: color.gray },   // captions/timestamps
  section: { family: font.medium, size: 11, letterSpacing: 1, textTransform: 'uppercase', color: color.gray },
  button:  { family: font.medium, size: 16 },
};
```

### Glass (the signature surface)
Two glass treatments. In RN, render a `<BlurView>` with a translucent fill + 1px border.

- **`glass`** (on the dark forest bg): `BlurView intensity={36} tint="light"`, overlay fill `rgba(255,255,255,0.10)`, border `1px rgba(255,255,255,0.22)`, radius `card`, subtle shadow. White text.
- **`glassLight`** (on light screens): `BlurView intensity={28} tint="light"`, fill `rgba(255,255,255,0.66)`, border `1px rgba(255,255,255,0.8)`, radius `card`, shadow `rgba(4,52,44,0.12)`. Used for the next-dose card, adherence strip, bottom sheet, dialogs, **and the floating tab bar**.

> The web prototype's "Glass blur" Tweak maps to `BlurView intensity` (0 = no blur, flat translucent). Default ≈ 18px CSS ≈ intensity 30–40.

### Buttons
- **Primary**: bg `teal`, white label, height 54, radius `sm` (14), `font.medium` 16, no shadow (subtle on FABs). Pressed: scale 0.98 / opacity 0.9.
- **Ghost**: transparent, 1px `teal` border, `teal` label, same metrics.
- **Glass** (on forest): `rgba(255,255,255,0.16)` fill, `rgba(255,255,255,0.34)` border, white label.
- **Danger ghost**: transparent, 1px `rgba(192,73,47,0.45)` border, `danger` label. Confirm-delete button is solid `danger`.

### Inputs
Height 52, radius `sm`, bg `surface`, 1px `inputBorder`; focus → 1px `teal` + 3px `rgba(29,158,117,0.14)` ring. Label sits **above** the field (`type.label`), never a floating placeholder. Glass variant on forest screens.

### Cards
`surface` bg, 1px `hairline`, radius `card` (22), padding 16. The **next-dose** card and **adherence strip** use `glassLight` (pale, no hard border). Flat brand = minimal shadow; glass = soft shadow only.

---

## Iconography
Lucide, 2px stroke, round caps. Use **`lucide-react-native`**. Icons in use (Lucide names): `Check, Plus, Clock, Bell, BellOff, User, Trash2, ChevronLeft, ChevronRight, ChevronDown, Pill, Camera, Sparkles, Calendar, Flame, Lock, Mail, Eye, EyeOff, SlidersHorizontal, Shield, X, ArrowRight, Image, Pencil, Send, Info, Key, LogOut, Activity, Moon, Sun, Home`. Stroke color follows context (teal on accent, forest on pale, gray on muted). No emoji.

## Logo & App icon
In `assets/` (outlined SVG, font-independent — safe to import via `react-native-svg-transformer`):
- `wordmark.svg` — "Simpli" roman near-black + "care." italic teal. Use on splash & auth.
- `icon-monogram.svg` (+ `-forest/-teal/-pale`) — the Instrument Serif "S" with a teal period. **Primary mark** (favicon/notification icon/header). This is the default app icon.
- `icon-capsule.svg` (+ `-forest/-teal`) — diagonal split pill. Alternate app icon.
- The app lets users pick their icon (Profile → Appearance) — ship all colorways.

---

## Navigation architecture

```
RootStack (native-stack, headerShown:false)
├─ AuthStack         (when signed out)
│   ├─ Splash → Onboarding(1-3) → SignUp / SignIn / Forgot → OnboardingComplete
└─ AppTabs           (when signed in) — custom floating glass tab bar
    ├─ HomeStack:    Home → MedDetail → MedEdit → MedHistory   (+ QuickAdd & DeleteDialog as modals)
    ├─ ScanStack:    ScanCapture → ScanResult
    ├─ (center FAB → QuickAdd modal)
    ├─ AIStack:      AIChat
    └─ ProfileStack: Profile → Notifications → Account&Security  (+ Calendar, Stats reachable from Profile/Home)
```

**Persistent tab bar:** a custom `tabBar` component rendered by `createBottomTabNavigator`. It is a **floating frosted-glass pill** (`glassLight`) inset 16px from the sides, 22px from the bottom, with a **raised center teal FAB (+)** for add. Tabs: **Home · Scan · ⊕ · AI · You**. It stays visible on the main pages and their pushed sub-pages; hide it on Splash/Onboarding/Auth and on full-screen modals (QuickAdd, DeleteDialog, ScanCapture, PushPreview). Give scroll views ~96px bottom content padding so content clears the bar.

---

## Screens (24)

> Per-screen exact layout, spacing and copy live in `design_reference/screens-*.jsx` and are visible in `gallery.html`. Below: purpose + the implementation-critical notes. Group → file map: auth = `screens-auth.jsx`, core = `screens-core.jsx`, history/AI = `screens-history-ai.jsx`, profile/utility = `screens-profile.jsx`.

### Auth & onboarding (forest textured bg, glass)
1. **Splash** — centered animated wordmark (shimmer sweep on "care"), tagline "Your health, simplified.", glass "Get started" + "I already have an account". 
2–4. **Onboarding 1–3** — glass hero cards: value prop ("Your medications, organized."), how-it-works (3 glass step rows), notification permission (Allow / Not now). Page dots. Slide 4-action requests `expo-notifications` permission.
5. **Sign in** — serif "Welcome back.", glass email/password fields, "Forgot password?", primary "Sign in", link to Sign up. **Sign in/up are separate screens, not a toggle.**
6. **Sign up** — serif "Create your account.", name/email/password, primary "Create account".
7. **Forgot password** — email field → "Send reset link"; on submit, swap to an inline confirmation state ("Check your inbox.") on the same screen.

### Core — daily use
8. **Home** — `glassLight` greeting screen. Top→bottom: greeting (`type.greet`) + date/“N of M taken”; **adherence strip** (this-week %: 7-day circle row with taken=teal-check / missed=gray-x / today=accent-ring / upcoming=faint, + streak pill) tappable to Calendar; **next-dose** glass card; medication list grouped by Morning/Afternoon/Evening/Night (section header + card of rows). Each row: circular checkbox (tap to toggle taken → pale fill + teal check + strikethrough), name (`Inter 500`), "time · dose". Add happens via the tab-bar center FAB.
9. **Quick-add** — bottom sheet (`glassLight`, top-rounded) over a blurred Home: name, dosage, **native time picker**, "Add medication". (Single add entry point — the FAB.)
10. **Medication detail** — back header + edit pencil; pill-chip icon + serif med name; pills for dose/frequency/time; "Instructions" card; "This week" adherence bar mini-graph (86% taken); "View full history".
11. **Medication edit** — same layout, editable fields; frequency as a select; **native time picker**; "Save changes"; **danger-ghost "Delete medication"** at the bottom → Delete dialog.
12. **Delete confirmation** — centered glass modal over blurred bg: trash glyph, "Remove {name}?", solid-danger "Remove medication", ghost "Keep it".
13. **Empty state** — serif "Nothing scheduled yet.", subtext, single glass CTA card with + icon. (Never an empty screen without a CTA.)

### History & adherence
14. **Adherence calendar** — `glassLight` 7-day strip + monthly grid (teal=taken, gray=missed, outlined=upcoming) + legend.
15. **Streak & stats** — forest bg; large serif streak numeral (`12`) with flame; 2×2 glass stat cards (% taken, best streak, doses logged, active meds); last-7-days bar.
16. **Per-medication history** — scrollable taken/missed log grouped by date (check/x status chips + timestamps).

### AI & scan
17. **AI chat** — **forest textured bg**. Serif hero "How can I help, Akshar?"; disclaimer pill "Informational only — not medical advice"; **glass AI bubbles** with a sparkle avatar; **deep-teal (`teal2`) user bubbles**; a "Suggested" prompt-chip section; glass input + teal send. (Wire to your AI provider; keep the disclaimer.)
18. **Photo scan — capture** — dark camera viewfinder; glass frame with **teal corner brackets**; "Line up the prescription label"; capture button + Upload. Use `expo-camera`.
19. **Scan result — review** — "Scanned from label" pill; OCR fields in an editable `glassLight` card (name/dose/frequency/time); "Save medication" / "Rescan".

### Profile & settings (light)
20. **Profile** — avatar, name, email (no raw user IDs); grouped setting cards (Reminders, Adherence, Streak, AI, Account); an **Appearance · App icon** picker (horizontal row of the logo SVGs — selectable); "Sign out" ghost.
21. **Notification preferences** — per-medication reminder toggles, reminder lead time, quiet hours. Wire to `expo-notifications`.
22. **Account & security** — editable display name/email; change password/email rows; **danger zone** (sign out, delete account).

### Utility
23. **Onboarding complete** — forest; big serif "You're all set."; teal/sage confetti accent marks; "Go to my medications".
24. **Push notification preview** — lock-screen mockup with glass notification banners using the app-icon (for app-store/pitch).

---

## Interactions & behavior
- **Tap targets** ≥ 44px; body input text 16px (senior-friendly).
- **Checkbox toggle**: optimistic; on mark-taken, optionally show a snackbar (`forest` bg, white text, 3s, "Undo").
- **Animations**: gentle. Entrance = small translateY rise (~0.5s, no opacity-fade-from-0 that could leave content hidden). Press = scale 0.98 / opacity dim. No bounces. The splash "care" shimmer is a looping gradient sweep (decorative).
- **Navigation**: pushes for detail/edit/history/sub-pages (back chevron returns); modals for quick-add & delete; tab switches for Home/Scan/AI/You.
- **Forms**: labels above inputs; teal focus ring; time always via native picker (never free text).

## State management
- `auth` (signed in/out) → switches Auth vs App navigators.
- `medications: { id, name, dose, time, group, taken, freq, note, notify }[]` — seed shape in `design_reference/scdata.js`. `toggleTaken(id)`, `add(med)`, `update(med)`, `remove(id)`.
- `notificationPrefs` (per-med toggle, lead time, quiet hours) → drives `expo-notifications` scheduling.
- `appIcon` (selected logo variant) — persist (e.g. AsyncStorage); used for the in-app monogram and notification icon.
- Use your existing data layer / backend; the prototype data is mock.

## What to avoid (brand rules)
No pure black/white in content · Inter never heavier than 500 · ALL CAPS only for section headers · no raw user IDs/technical strings · one add entry point (the FAB) · native time picker only · no empty state without a CTA · keep the AI "informational, not medical advice" disclaimer.

## Files in this bundle
- `IMPLEMENTATION_PROMPT.md` — paste-ready kickoff prompt for Claude Code.
- `design_reference/` — HTML/JSX/CSS prototypes + `scdata.js` (seed shape).
- `assets/` — logo & app-icon SVGs (outlined).
- Open `design_reference/gallery.html` to see all 24 screens; `design_reference/app.html` to click through.
