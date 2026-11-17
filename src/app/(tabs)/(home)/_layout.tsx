import { Stack } from "expo-router";

import { colors } from "../../../constants/colors";

/**
 * This tab's own stack: screens opened from it (a Galaxy, a story) slide in
 * on top while the tab bar stays visible, and Back returns within the tab.
 */
export default function TabStackLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.plum } }} />;
}
