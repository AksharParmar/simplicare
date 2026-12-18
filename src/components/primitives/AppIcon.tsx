import { View, type ViewStyle } from "react-native";
import CapsuleForest from "../../../assets/brand/icon-capsule-forest.svg";
import CapsuleTeal from "../../../assets/brand/icon-capsule-teal.svg";
import MonogramForest from "../../../assets/brand/icon-monogram-forest.svg";
import MonogramPale from "../../../assets/brand/icon-monogram-pale.svg";
import MonogramTeal from "../../../assets/brand/icon-monogram-teal.svg";
import type { AppIconKey } from "../../utils/profile-prefs";

const REGISTRY = {
  "monogram-forest": MonogramForest,
  "monogram-teal": MonogramTeal,
  "monogram-pale": MonogramPale,
  "capsule-forest": CapsuleForest,
  "capsule-teal": CapsuleTeal,
} as const;

type Props = {
  name: AppIconKey;
  size?: number;
  style?: ViewStyle;
};

export function AppIcon({ name, size = 56, style }: Props) {
  const Svg = REGISTRY[name];
  return (
    <View style={[{ width: size, height: size, borderRadius: size * 0.23, overflow: "hidden" }, style]}>
      <Svg width={size} height={size} />
    </View>
  );
}
