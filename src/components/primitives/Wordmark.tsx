import { Text } from "react-native";
import { color, font } from "../../theme/tokens";

type Props = {
  size?: number;
  light?: boolean;
  accent?: string;
};

export function Wordmark({ size = 26, light = false, accent }: Props) {
  const baseColor = light ? "#FFFFFF" : color.ink;
  const accentColor = accent ?? (light ? color.sage : color.teal);
  return (
    <Text
      style={{
        fontFamily: font.serif,
        fontSize: size,
        color: baseColor,
        includeFontPadding: false,
      }}
      numberOfLines={1}
    >
      Simpli
      <Text style={{ fontFamily: font.serifItalic, color: accentColor }}>care</Text>
      <Text style={{ color: accentColor }}>.</Text>
    </Text>
  );
}
