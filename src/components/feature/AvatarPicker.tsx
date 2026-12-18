import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { Alert, Image, Pressable, View } from "react-native";
import { color } from "../../theme/tokens";
import { Icon } from "../primitives/Icon";

type Props = {
  uri: string | null;
  onChange: (next: string | null) => void;
  size?: number;
};

const PHOTO_FILENAME = "profile-photo.jpg";

async function persistPhoto(srcUri: string): Promise<string> {
  const docDir = FileSystem.documentDirectory ?? "";
  const dest = `${docDir}${PHOTO_FILENAME}`;
  try {
    await FileSystem.deleteAsync(dest, { idempotent: true });
  } catch {
    /* ignore */
  }
  await FileSystem.copyAsync({ from: srcUri, to: dest });
  return dest;
}

export function AvatarPicker({ uri, onChange, size = 96 }: Props) {
  const onPress = async () => {
    Alert.alert(
      "Profile photo",
      undefined,
      [
        {
          text: "Choose from library",
          onPress: async () => {
            const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!perm.granted) {
              Alert.alert(
                "Permission needed",
                "Allow Simplicare to access your photo library to set a profile photo."
              );
              return;
            }
            const res = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ["images"],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.85,
            });
            if (res.canceled || !res.assets?.[0]?.uri) return;
            const persisted = await persistPhoto(res.assets[0].uri);
            onChange(persisted);
          },
        },
        ...(uri
          ? [
              {
                text: "Remove",
                style: "destructive" as const,
                onPress: () => onChange(null),
              },
            ]
          : []),
        { text: "Cancel", style: "cancel" as const },
      ],
      { cancelable: true }
    );
  };

  const badgeSize = Math.max(28, size * 0.32);
  const badgeOffset = -Math.round(badgeSize * 0.08);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        width: size,
        height: size,
        position: "relative",
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {/* Circular avatar — clips photo to a circle */}
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color.pale,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {uri ? (
          <Image source={{ uri }} style={{ width: size, height: size }} />
        ) : (
          <Icon name="User" size={size * 0.45} color={color.forest} />
        )}
      </View>

      {/* Camera badge — sibling overlay, lives outside the clipped circle */}
      <View
        style={{
          position: "absolute",
          bottom: badgeOffset,
          right: badgeOffset,
          width: badgeSize,
          height: badgeSize,
          borderRadius: badgeSize / 2,
          backgroundColor: color.teal,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 2,
          borderColor: "#FFFFFF",
        }}
      >
        <Icon name="Camera" size={badgeSize * 0.5} color="#FFFFFF" strokeWidth={2.2} />
      </View>
    </Pressable>
  );
}
