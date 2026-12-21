import dayjs from "dayjs";
import { Text, View } from "react-native";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Check } from "../primitives/Check";
import { Icon } from "../primitives/Icon";
import { Tappable } from "../primitives/Tappable";
import { pressScale } from "../../theme/motion";

type Props = {
  name: string;
  timeLabel: string;
  dose: string;
  taken: boolean;
  // When it was marked taken: shown as a "Taken 8:14 AM" stamp, the answer
  // to "did I take it?" (absent on legacy records).
  takenAtISO?: string;
  // Time has passed and it isn't taken yet.
  late?: boolean;
  first?: boolean;
  onToggle: () => void;
  onOpen?: () => void;
};

export function MedRow({ name, timeLabel, dose, taken, takenAtISO, late, first, onToggle, onOpen }: Props) {
  const stamp = taken ? (takenAtISO ? `Taken ${dayjs(takenAtISO).format("h:mm A")}` : "Taken") : null;
  const toggle = () => {
    if (taken) haptic.light();
    else haptic.success();
    onToggle();
  };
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
        accessibilityLabel={`${name}, ${dose}, ${timeLabel}${late ? ", late" : ""}${stamp ? `, ${stamp}` : ""}`}
        accessibilityActions={onOpen ? [{ name: "activate" }, { name: "open", label: "Open details" }] : undefined}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "open") onOpen?.();
          else toggle();
        }}
      >
        <Check done={taken} />
      </Tappable>
      <Tappable
        dim
        scaleTo={1}
        onPress={onOpen}
        disabled={!onOpen}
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
        <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, fontVariant: ["tabular-nums"] }}>
          {timeLabel} · {dose}
          {late ? <Text style={{ color: color.danger }}> · Late</Text> : null}
        </Text>
        {stamp ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
            <Icon name="Check" size={12} color={color.accent} strokeWidth={2.4} />
            <Text style={{ fontFamily: font.medium, fontSize: 12, color: color.accent, fontVariant: ["tabular-nums"] }}>
              {stamp}
            </Text>
          </View>
        ) : null}
      </Tappable>
      {onOpen ? (
        <Tappable
          scaleTo={pressScale.icon}
          onPress={onOpen}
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
}
