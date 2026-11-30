import { Stack } from "expo-router";

import { colors } from "../../constants/colors";

// Open on the Welcome screen when logged out.
export const unstable_settings = { initialRouteName: "welcome" };

/** Logged-out screens: Welcome (first), then log in or sign up. */
export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.plum } }} />;
}
