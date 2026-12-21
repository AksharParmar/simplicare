// Shared motion presets so every surface moves with the same physics.
// Reanimated's springs/timings default to ReduceMotion.System, so these all
// collapse to instant changes when the OS "Reduce Motion" setting is on.
//
// Springs are specified the way Apple's design talks do: a damping ratio
// (1 = critically damped, no overshoot; < 1 bounces) and a response (seconds
// to get most of the way to the target; not a duration). `appleSpring`
// converts that pair into Reanimated's physical stiffness/damping with mass 1.
// Default to damping 1; add bounce only when a gesture handed over momentum.
import { Easing, FadeInDown, LinearTransition, type WithSpringConfig, type WithTimingConfig } from "react-native-reanimated";

export function appleSpring(response: number, dampingRatio = 1): WithSpringConfig {
  const stiffness = ((2 * Math.PI) / response) ** 2;
  return { mass: 1, stiffness, damping: (4 * Math.PI * dampingRatio) / response };
}

export const spring = {
  // Default UI spring: presses, toggles, segment thumbs, tab indicator.
  snappy: appleSpring(0.3, 1),
  // Release after a press. Same feel as the press itself: no bounce, the
  // finger lifting didn't throw anything.
  release: appleSpring(0.3, 1),
  // Repositioning something across the screen (pages, panels).
  move: appleSpring(0.4, 1),
  // Sheets and dialogs presented by a tap.
  sheet: appleSpring(0.35, 1),
  // A sheet/drawer/card released from a drag: carries the finger's velocity,
  // so a little overshoot reads as momentum (Apple's drawer: 0.8 / 0.3).
  fling: appleSpring(0.3, 0.8),
  // Small celebratory pop (dose checked) — the one deliberate bounce.
  pop: appleSpring(0.28, 0.75),
  // Something leaving the screen (sheet, dialog, toast, drawer). Slightly
  // under-damped but clamped, so it moves like a spring yet stops dead at the
  // edge, and the completion callback fires the moment it's gone.
  dismiss: { ...appleSpring(0.32, 0.85), overshootClamping: true },
} satisfies Record<string, WithSpringConfig>;

export const timing = {
  fast: { duration: 160, easing: Easing.out(Easing.cubic) },
  base: { duration: 240, easing: Easing.out(Easing.cubic) },
  exit: { duration: 200, easing: Easing.in(Easing.cubic) },
} satisfies Record<string, WithTimingConfig>;

// How far a control shrinks while held.
export const pressScale = {
  button: 0.97,
  card: 0.985,
  icon: 0.92,
} as const;

// Where a released gesture would come to rest, scroll-deceleration style
// (Apple's projection from "Designing Fluid Interfaces"). Choose the snap
// target nearest `position + project(velocity)`, not nearest the release point.
// 0.998 ≈ normal scroll feel, 0.99 snappier.
export function project(velocity: number, decelerationRate = 0.998): number {
  "worklet";
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

// Progressive resistance past a boundary: the further the drag goes, the less
// the content follows, instead of a hard stop. `dimension` is the size of the
// draggable axis (the sheet's height, the page's width).
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  "worklet";
  if (dimension <= 0) return 0;
  const sign = overshoot < 0 ? -1 : 1;
  const d = Math.abs(overshoot);
  return (sign * (d * dimension * constant)) / (dimension + constant * d);
}

// Put an Apple-style spring on a Reanimated layout-animation builder
// (entering/exiting/layout), e.g. `appleSpringify(LinearTransition.springify())`.
type SpringBuilder<T> = { mass(v: number): T; stiffness(v: number): T; damping(v: number): T };
export function appleSpringify<T extends SpringBuilder<T>>(builder: T, response = 0.35, dampingRatio = 1): T {
  const c = appleSpring(response, dampingRatio);
  return builder
    .mass(1)
    .stiffness(c.stiffness as number)
    .damping(c.damping as number);
}

// Rows/fields reflowing when siblings appear or disappear.
export const layoutSpring = () => appleSpringify(LinearTransition.springify());

// Entrance for stacked content (auth screens): a short fade and an 8pt rise,
// the first few items a beat apart and the rest together, so a form is ready
// in ~300ms instead of trickling in item by item. Critically damped: content
// appearing on its own has no momentum to overshoot with.
export const enterUp = (i: number, base = 40) =>
  appleSpringify(FadeInDown.springify(), 0.4)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] })
    .delay(base + Math.min(i, 3) * 40);
