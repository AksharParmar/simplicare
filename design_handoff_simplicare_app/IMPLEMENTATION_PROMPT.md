# Implementation Prompt — paste into Claude Code

> Use this as your opening message to Claude Code, run from the root of your existing SimpliCare Expo / React Native repo. Keep `README.md` (in this handoff folder) open as the spec.

---

You are implementing the **SimpliCare** app UI/UX into this existing Expo / React Native project. A complete design spec and HTML/React design references are in `design_handoff_simplicare_app/`. **Read `design_handoff_simplicare_app/README.md` first** — it has the design tokens, navigation architecture, per-screen notes, and the web→React-Native library mapping. Open `design_reference/gallery.html` (all 24 screens) and `design_reference/app.html` (click-through) in a browser to see the intended result; read `design_reference/screens-*.jsx` and `sc-app.css` for exact layout, spacing, and copy.

**The HTML/JSX files are design references, not code to copy** — recreate them natively using this repo's existing conventions (navigation, state, components). Match the design pixel-faithfully (it's high-fidelity).

### Goals
Build the full hybrid-glass UI: a textured deep-forest background with restrained frosted glass on immersive screens, lighter flat cards on list screens, **Instrument Serif** display + **Inter** UI type, teal (`#1D9E75`) accent.

### Do this in order
1. **Audit the repo.** Tell me the RN/Expo version, navigation library, state approach, and existing component/theme structure before writing code. Reuse what exists; don't duplicate.
2. **Foundations.**
   - Add `src/theme/tokens.ts` from the README's Design Tokens (colors, radii, spacing, type scale).
   - Load fonts: `@expo-google-fonts/instrument-serif` + `@expo-google-fonts/inter` (300/400/500) via `expo-font`.
   - Install/confirm: `expo-blur`, `expo-linear-gradient`, `lucide-react-native`, `react-native-svg` + `react-native-svg-transformer`, `@react-native-community/datetimepicker`, `expo-notifications`, `expo-camera`.
   - Build shared primitives matching the spec: `<GlassCard variant="glass|glassLight">` (BlurView + translucent fill + border), `<Button variant="primary|ghost|glass|danger">`, `<Field>` (label-above input + teal focus), `<Check>` (circular checkbox), `<Toggle>`, `<Pill>`, `<SectionLabel>`, `<Wordmark>`, `<ForestBackground>` (LinearGradient + noise overlay), and an `<Icon>` wrapper over `lucide-react-native`.
3. **Navigation.** Set up the architecture in the README: Auth stack vs App tabs, with a **custom floating glass tab bar** (Home · Scan · ⊕ center FAB · AI · You) that persists across main pages and hides on auth/onboarding/full-screen modals. Add ~96px bottom scroll padding so content clears the bar.
4. **Screens.** Implement all 24 (groups: auth & onboarding, core daily use, history & adherence, AI & scan, profile & settings, utility). Start with the core flow (Splash → Onboarding → Sign in → Home → Med detail/edit → Quick-add → Delete) so it's runnable, then the rest. Use the exact copy from the references.
5. **Wire behavior** to this repo's data layer: medication CRUD + toggle-taken, `expo-notifications` scheduling from notification prefs, `expo-camera` for scan, and the AI chat to our provider (keep the "informational, not medical advice" disclaimer). Persist the user-selected app icon.

### Constraints (brand rules)
- Never pure black/white in content; use the token neutrals. Inter never heavier than 500. ALL CAPS only for section labels.
- One add entry point (the center FAB). Time entry only via the native picker. No empty state without a CTA. Never expose raw user IDs.
- Glassmorphism via `BlurView` — keep it restrained (frosted, not heavy). Flat cards on dense list screens.

### As you go
- Show me each screen running on a simulator/Expo Go and compare against `gallery.html` before moving on.
- Flag anything in the repo that conflicts with the spec instead of guessing.
- Keep components small, reusable, and consistent with the existing codebase style.

Start with step 1: audit the repo and report back what you find, then propose the file structure before implementing.
