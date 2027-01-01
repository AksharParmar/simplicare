import { memo } from "react";
import { Text, View } from "react-native";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Check } from "../primitives/Check";
import { Icon } from "../primitives/Icon";
import { Tappable } from "../primitives/Tappable";
import { pressScale } from "../../theme/motion";
import type { ItemKind } from "../../utils/item-kind";
import { KindBadge } from "./KindBadge";

type Props = {
  // Handed back to onToggle and onOpen, so every row can share one function.
  id: string;
  name: string;
  timeLabel: string;
  dose: string;
  taken: boolean;
  // When it was marked taken, e.g. "8:14 AM": shown as a "Taken 8:14 AM" stamp,
  // the answer to "did I take it?" (absent on legacy records).
  takenAt?: string;
  // Time has passed and it isn't taken yet.
  late?: boolean;
  first?: boolean;
  // Set when the list mixes medications and supplements.
  kind?: ItemKind;
  // Short status after the time, e.g. "Day 3 of 7".
  extra?: string;
  onToggle: (id: string) => void;
  onOpen?: (id: string) => void;
};

// Memoised, so checking a dose redraws its own row and not the whole list.
// That only works while each prop is plain text, a number or a flag, and the
// functions stay the same between renders. Anything that depends on the clock
// or time zone is worked out by the parent and passed in, or it would go stale.
export const MedRow = memo(function MedRow({ id, name, timeLabel, dose, taken, takenAt, late, first, kind, extra, onToggle, onOpen }: Props) {
  const stamp = taken ? (takenAt ? `Taken ${takenAt}` : "Taken") : null;
  // The badge is colour + icon + word; say the kind out loud too.
  const kindWord = kind === "supplement" ? ", supplement" : "";
  const toggle = () => {
    if (taken) haptic.light();
    else haptic.success();
    onToggle(id);
  };
  const open = onOpen ? () => onOpen(id) : undefined;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        paddingVertical: 14,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: "rgba(0,0,0,0.06)",
      }}
    >
      {/* The checkbox is the row's one screen-reader stop: it reads the whole
          dose with its state, toggles on double-tap, and offers "Open details"
          as an action, instead of three stops per row. */}
      <Tappable
        scaleTo={pressScale.icon}
        onPress={toggle}
        hitSlop={10}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: taken }}
        accessibilityLabel={`${name}${kindWord}${dose ? `, ${dose}` : ""}, ${timeLabel}${extra ? `, ${extra}` : ""}${late ? ", late" : ""}${stamp ? `, ${stamp}` : ""}`}
        accessibilityActions={open ? [{ name: "activate" }, { name: "open", label: "Open details" }] : undefined}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "open") open?.();
          else toggle();
        }}
      >
        <Check done={taken} />
      </Tappable>
      <Tappable
        dim
        scaleTo={1}
        onPress={open}
        disabled={!open}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={{ flex: 1, flexDirection: "column", gap: 2 }}
      >
        <Text
          style={{
            fontFamily: font.medium,
            fontSize: 16,
            color: taken ? color.textSecondary : color.ink,
          }}
          numberOfLines={2}
        >
          {name}
        </Text>
        {/* Time and dose wrap rather than truncate at large text sizes. */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, fontVariant: ["tabular-nums"], flexShrink: 1 }}>
            {timeLabel}
            {dose ? ` · ${dose}` : ""}
            {extra ? ` · ${extra}` : ""}
            {late ? <Text style={{ color: color.danger }}> · Late</Text> : null}
          </Text>
          {kind ? <KindBadge kind={kind} /> : null}
        </View>
        {stamp ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
            <Icon name="Check" size={12} color={color.accent} strokeWidth={2.4} />
            <Text style={{ fontFamily: font.medium, fontSize: 12, color: color.accent, fontVariant: ["tabular-nums"] }}>
              {stamp}
            </Text>
          </View>
        ) : null}
      </Tappable>
      {open ? (
        <Tappable
          scaleTo={pressScale.icon}
          onPress={open}
          hitSlop={10}
          style={{ padding: 4 }}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        >
          <Icon name="ChevronRight" size={18} color="#C9C8C2" />
        </Tappable>
      ) : null}
    </View>
  );
});
