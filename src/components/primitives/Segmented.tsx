// Segmented control with a spring-driven thumb that slides between options
// (instead of the selected background jumping in one frame). Label colours
// cross-fade with the thumb's position so the change reads as one motion.
//
// variant "track": pale track, white floating thumb (List/Calendar, Day/Week/Month).
// variant "chips": separate bordered chips, a teal thumb glides over them (frequency).
import { useEffect, useRef, useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Animated, {
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { spring } from "../../theme/motion";
import { color, font, radius } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Icon, type IconName } from "./Icon";
import { Tappable } from "./Tappable";

const NONE_POS = -10;

export type SegmentOption<T extends string> = { value: T; label: string; icon?: IconName };

type Props<T extends string> = {
  options: SegmentOption<T>[];
  // null = nothing chosen yet (no thumb), e.g. a value the user must pick.
  value: T | null;
  onChange: (next: T) => void;
  variant?: "track" | "chips";
  height?: number;
  fontSize?: number;
};

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  variant = "track",
  height,
  fontSize = 13,
}: Props<T>) {
  const chips = variant === "chips";
  const pad = chips ? 0 : 3;
  const gap = chips ? 6 : 0;
  const h = height ?? (chips ? 44 : 40);
  const innerRadius = chips ? radius.sm : 10;

  const [width, setWidth] = useState(0);
  const n = options.length;
  const segW = width > 0 ? (width - pad * 2 - gap * (n - 1)) / n : 0;
  const found = options.findIndex((o) => o.value === value);
  const none = value === null || found < 0;
  const index = none ? -1 : found;

  // Thumb position in "segments" (0..n-1), so labels can interpolate against
  // it. Parked far off to the left when nothing is selected.
  const pos = useSharedValue(none ? NONE_POS : index);
  const wasNone = useRef(none);
  const segWidth = useSharedValue(segW);
  const ready = useSharedValue(0);
  // Pressing the selected segment squeezes the thumb (iOS behaviour);
  // pressing another one dims its label. Both respond on touch-down.
  const thumbHeld = useSharedValue(0);

  useEffect(() => {
    segWidth.set(segW);
  }, [segW, segWidth]);

  useEffect(() => {
    // Jump (don't animate) to the initial position before the first layout,
    // and on the first pick after "nothing selected" (no fly-in from offstage).
    const jump = !ready.get() || wasNone.current || index < 0;
    pos.set(index < 0 ? NONE_POS : jump ? index : withSpring(index, spring.snappy));
    wasNone.current = index < 0;
  }, [index, pos, ready]);

  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
    ready.set(1);
  };

  const thumbStyle = useAnimatedStyle(() => ({
    width: segWidth.value,
    opacity: segWidth.value > 0 && pos.value > -0.5 ? 1 : 0,
    transform: [
      { translateX: pad + pos.value * (segWidth.value + gap) },
      { scale: 1 - 0.05 * thumbHeld.value },
    ],
  }));

  const activeText = chips ? "#FFFFFF" : color.forest;
  const idleText = chips ? color.ink : color.gray;

  return (
    <View
      onLayout={onLayout}
      accessibilityRole="tablist"
      style={{
        height: h + pad * 2,
        borderRadius: innerRadius + pad,
        backgroundColor: chips ? "transparent" : color.pale,
      }}
    >
      {chips ? (
        <View style={{ position: "absolute", inset: 0, flexDirection: "row", gap }}>
          {options.map((o) => (
            <View
              key={o.value}
              style={{
                flex: 1,
                borderRadius: innerRadius,
                backgroundColor: color.surface,
                borderWidth: 1,
                borderColor: color.inputBorder,
              }}
            />
          ))}
        </View>
      ) : null}

      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            top: pad,
            left: 0,
            height: h,
            borderRadius: innerRadius,
            backgroundColor: chips ? color.accent : color.surface,
          },
          chips
            ? null
            : {
                shadowColor: color.forest,
                shadowOpacity: 0.1,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 2 },
                elevation: 2,
              },
          thumbStyle,
        ]}
      />

      <View style={{ position: "absolute", inset: pad, flexDirection: "row", gap }}>
        {options.map((o, i) => (
          <Tappable
            key={o.value}
            dim={i !== index}
            scaleTo={1}
            onPressIn={() => {
              if (i === index) thumbHeld.set(withSpring(1, spring.snappy));
            }}
            onPressOut={() => {
              thumbHeld.set(withSpring(0, spring.release));
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: i === index }}
            onPress={() => {
              if (o.value === value) return;
              haptic.selection();
              onChange(o.value);
            }}
            style={{
              flex: 1,
              flexDirection: "row",
              gap: 7,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 2,
            }}
          >
            {o.icon ? (
              <Icon
                name={o.icon}
                size={15}
                color={i === index ? activeText : idleText}
                strokeWidth={1.8}
              />
            ) : null}
            <SegmentLabel
              label={o.label}
              i={i}
              pos={pos}
              fontSize={fontSize}
              active={activeText}
              idle={idleText}
            />
          </Tappable>
        ))}
      </View>
    </View>
  );
}

function SegmentLabel({
  label,
  i,
  pos,
  fontSize,
  active,
  idle,
}: {
  label: string;
  i: number;
  pos: SharedValue<number>;
  fontSize: number;
  active: string;
  idle: string;
}) {
  const style = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(pos.value - i));
    return { color: interpolateColor(near, [0, 1], [idle, active]) };
  });
  return (
    <Animated.Text
      numberOfLines={1}
      maxFontSizeMultiplier={1.4}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      style={[{ fontFamily: font.medium, fontSize }, style]}
    >
      {label}
    </Animated.Text>
  );
}
