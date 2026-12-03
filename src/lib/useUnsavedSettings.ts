import { usePreventRemove } from "expo-router";
import { Alert } from "react-native";

export function useUnsavedSettings(changed: boolean, saving: boolean, discard: () => void) {
  return usePreventRemove(changed || saving, ({ repeat }) => {
    if (saving) return;
    Alert.alert("Discard your changes?", undefined, [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => {
        discard();
        repeat();
      } },
    ]);
  });
}
