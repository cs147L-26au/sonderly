import { Stack } from "expo-router";

import { colors } from "../../../constants/colors";

/**
 * This tab's own stack: screens opened from it (a Galaxy, a story) slide in
 * on top while the tab bar stays visible, and Back returns within the tab.
 *
 * fullScreenGestureEnabled: false turns off iOS's "swipe anywhere to go
 * back", so dragging a progress bar (ScrubBar) can't slide the page away,
 * however fast. Swiping from the left edge still goes back.
 */
export default function TabStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.plum },
        fullScreenGestureEnabled: false,
      }}
    />
  );
}
