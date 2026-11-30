import { useRouter } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconButton } from "./IconButton";
import { BackIcon } from "./icons";
import { spacing } from "../constants/spacing";

/**
 * The usual Back chevron for the log in and sign up screens, floating in the
 * top left with no bar behind it (the top bar is see-through everywhere).
 * Goes back to the Welcome screen.
 */
export function AuthBackButton() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ position: "absolute", top: insets.top + spacing.xs, left: spacing.md, zIndex: 1 }}>
      <IconButton
        icon={BackIcon}
        label="Back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/welcome"))}
      />
    </View>
  );
}
