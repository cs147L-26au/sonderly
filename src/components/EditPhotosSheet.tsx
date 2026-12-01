import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, LayoutAnimation, Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CloseIcon, UploadPhotoIcon } from "./icons";
import { colors } from "../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import { MAX_PHOTOS, updateStoryPhotos, type EditedPhoto, type StoryPhoto } from "../data/stories";

const TILE_SIZE = 88;

type Props = {
  visible: boolean;
  storyId: string;
  authorId: string;
  /** The story's photos now, in order. */
  photos: StoryPhoto[];
  onClose: () => void;
  /** Called after saving, so the story page can reload its photos. */
  onSaved: () => void;
};

/**
 * Edit photos on a story you've shared, from the "..." menu. Looks like the
 * Photos box on the record page: a tile per photo with a remove button, and
 * a dashed Add tile while there's room (up to 3). Nothing changes until you
 * tap Save; Cancel leaves the story as it was.
 */
export function EditPhotosSheet({ visible, storyId, authorId, photos, onClose, onSaved }: Props) {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<EditedPhoto[]>([]);
  const [saving, setSaving] = useState(false);

  // Start from the story's current photos each time the sheet opens.
  useEffect(() => {
    if (visible) setItems(photos.map((photo) => ({ kind: "existing", photo })));
  }, [visible, photos]);

  const changed =
    items.length !== photos.length ||
    items.some((it, i) => it.kind === "new" || it.photo.id !== photos[i]?.id);

  const add = async () => {
    const room = MAX_PHOTOS - items.length;
    if (room <= 0) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: room > 1,
        selectionLimit: room,
        quality: 0.8, // also turns HEIC into JPEG on iPhones
      });
      if (result.canceled) return;
      const picked: EditedPhoto[] = result.assets.map((a) => ({
        kind: "new",
        photo: { uri: a.uri, width: a.width, height: a.height, mimeType: a.mimeType },
      }));
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setItems((current) => [...current, ...picked].slice(0, MAX_PHOTOS));
    } catch (e) {
      Alert.alert("Couldn't open your photos", e instanceof Error ? e.message : String(e));
    }
  };

  const remove = (index: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setItems((current) => current.filter((_, i) => i !== index));
  };

  const cancel = () => {
    if (saving) return;
    if (!changed) return onClose();
    Alert.alert("Discard your changes?", "Your story's photos will stay as they were.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: onClose },
    ]);
  };

  const save = async () => {
    if (!changed || saving) return onClose();
    setSaving(true);
    try {
      await updateStoryPhotos(storyId, authorId, photos, items);
      onSaved();
      onClose();
    } catch (e) {
      Alert.alert("Couldn't save your photos", e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={cancel}>
      <View style={{ flex: 1, backgroundColor: colors.plum, paddingBottom: insets.bottom + spacing.md }}>
        {/* Cancel, title, Save */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: spacing.md,
            paddingTop: spacing.sm,
          }}
        >
          <Pressable
            onPress={cancel}
            disabled={saving}
            accessibilityRole="button"
            style={{ minWidth: 72, minHeight: minTouchTarget, justifyContent: "center" }}
          >
            <Text style={[typography.button, { color: colors.white }]}>Cancel</Text>
          </Pressable>
          <Text style={[typography.title, { flex: 1, textAlign: "center" }]} accessibilityRole="header">
            Edit photos
          </Text>
          <Pressable
            onPress={save}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={saving ? "Saving photos" : "Save photos"}
            style={{ minWidth: 72, minHeight: minTouchTarget, alignItems: "flex-end", justifyContent: "center" }}
          >
            {saving ? (
              <ActivityIndicator color={colors.blush} />
            ) : (
              <Text style={[typography.button, { color: colors.blush, fontFamily: fonts.semiBold }]}>Save</Text>
            )}
          </Pressable>
        </View>

        <View style={{ flex: 1, justifyContent: "center", gap: spacing.md, padding: spacing.lg }}>
          <View style={{ flexDirection: "row", justifyContent: "center", gap: spacing.sm }}>
            {items.map((it, i) => (
              <View key={it.kind === "existing" ? it.photo.id : it.photo.uri}>
                <Image
                  source={{ uri: it.kind === "existing" ? it.photo.url : it.photo.uri }}
                  style={{ width: TILE_SIZE, height: TILE_SIZE, borderRadius: radius.md }}
                  accessibilityLabel={`Photo ${i + 1}`}
                />
                <Pressable
                  onPress={() => remove(i)}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove photo ${i + 1}`}
                  hitSlop={10}
                  style={({ pressed }) => ({
                    position: "absolute",
                    top: -6,
                    right: -6,
                    width: 24,
                    height: 24,
                    borderRadius: radius.full,
                    backgroundColor: colors.plum,
                    borderWidth: 1,
                    borderColor: colors.white,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <CloseIcon size={14} color={colors.white} />
                </Pressable>
              </View>
            ))}
            {items.length < MAX_PHOTOS && (
              <Pressable
                onPress={add}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Add photos"
                style={({ pressed }) => ({
                  width: TILE_SIZE,
                  height: TILE_SIZE,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderStyle: "dashed",
                  borderColor: "rgba(255, 255, 255, 0.6)",
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <UploadPhotoIcon size={iconSize.md} color={colors.white} />
              </Pressable>
            )}
          </View>
          <Text style={[typography.caption, { textAlign: "center" }]}>
            Up to {MAX_PHOTOS} photos, shown around your star. Remove all of them to share just your voice.
          </Text>
        </View>
      </View>
    </Modal>
  );
}
