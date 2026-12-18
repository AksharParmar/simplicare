import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { color, font, radius } from "../../theme/tokens";
import { Icon } from "../primitives/Icon";
import { formatHHmmTo12h } from "../../utils/time";

type Props = {
  value: string;
  onChange: (hhmm: string) => void;
};

function dateFromHHmm(hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setHours(h ?? 8, m ?? 0, 0, 0);
  return d;
}

function hhmmFromDate(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function TimePicker({ value, onChange }: Props) {
  const [androidOpen, setAndroidOpen] = useState(false);

  if (Platform.OS === "ios") {
    return (
      <View
        style={{
          backgroundColor: color.surface,
          borderWidth: 1,
          borderColor: "rgba(0,0,0,0.08)",
          borderRadius: radius.sm,
          paddingVertical: 4,
          alignItems: "center",
        }}
      >
        <DateTimePicker
          value={dateFromHHmm(value)}
          mode="time"
          display="spinner"
          onChange={(_: DateTimePickerEvent, d?: Date) => d && onChange(hhmmFromDate(d))}
          textColor={color.ink}
          style={{ height: 132 }}
        />
      </View>
    );
  }

  return (
    <>
      <Pressable
        onPress={() => setAndroidOpen(true)}
        style={{
          height: 52,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: color.inputBorder,
          backgroundColor: color.surface,
          paddingHorizontal: 15,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Text style={{ fontFamily: font.regular, fontSize: 16, color: color.ink }}>
          {formatHHmmTo12h(value)}
        </Text>
        <Icon name="Clock" size={18} color={color.gray} />
      </Pressable>
      {androidOpen ? (
        <DateTimePicker
          value={dateFromHHmm(value)}
          mode="time"
          is24Hour={false}
          onChange={(_e: DateTimePickerEvent, d?: Date) => {
            setAndroidOpen(false);
            if (d) onChange(hhmmFromDate(d));
          }}
        />
      ) : null}
    </>
  );
}
