import { Stack } from "expo-router";

import { colors } from "../../../constants/colors";

/**
 * The Share tab's own stack: the prompt page, then the record page slides in
 * on top while the tab bar stays visible, and Back returns to the prompt.
 *
 * fullScreenGestureEnabled: false turns off iOS's "swipe anywhere to go
 * back", so dragging a progress bar (ScrubBar) can't slide the page away,
 * however fast. Swiping from the left edge still goes back.
 */
export default function ShareStackLayout() {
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
