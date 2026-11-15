import { Stack } from "expo-router";

import { colors } from "../../constants/colors";

// Open on the login screen when logged out.
export const unstable_settings = { initialRouteName: "login" };

/** Logged-out screens: log in (first) and sign up. */
export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.plum } }} />;
}
