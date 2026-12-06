import {
  Montserrat_400Regular,
  Montserrat_500Medium,
  Montserrat_600SemiBold,
  useFonts,
} from "@expo-google-fonts/montserrat";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { colors } from "../constants/colors";
import { BreadcrumbProvider } from "../components/Breadcrumbs";
import { DialogProvider } from "../components/Dialog";
import { LaunchSplash } from "../components/LaunchSplash";
import { AuthProvider, useAuth } from "../lib/auth";

// Keep the splash screen up until the fonts are loaded and we know whether
// someone is logged in, so returning users never see a flash of the login
// screen (or of text in the wrong font).
void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <AuthProvider>
      {/* Page names for the breadcrumbs under each top bar */}
      <BreadcrumbProvider>
        {/* The app's pop-ups (useDialog), above every screen */}
        <DialogProvider>
          <RootNavigator />
        </DialogProvider>
      </BreadcrumbProvider>
    </AuthProvider>
  );
}

/**
 * Logged out: only the (auth) screens exist (login, sign up).
 * Logged in:  only the (tabs) screens exist.
 * Logging in or out switches between them automatically.
 */
function RootNavigator() {
  const { session, isLoading } = useAuth();
  const [fontsLoaded, fontError] = useFonts({
    Montserrat_400Regular,
    Montserrat_500Medium,
    Montserrat_600SemiBold,
  });
  // If the fonts fail to load, carry on with the system font rather than hang.
  const fontsReady = fontsLoaded || fontError !== null;
  const isReady = !isLoading && fontsReady;

  const [showLaunch, setShowLaunch] = useState(true);
  const finishLaunch = useCallback(() => setShowLaunch(false), []);

  if (!isReady) return null; // splash screen is still showing

  const loggedIn = session !== null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <View
        style={{ flex: 1 }}
        pointerEvents={showLaunch ? "none" : "auto"}
        accessibilityElementsHidden={showLaunch}
        importantForAccessibility={showLaunch ? "no-hide-descendants" : "auto"}
      >
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.plum } }}>
          <Stack.Protected guard={loggedIn}>
            <Stack.Screen name="(tabs)" />
          </Stack.Protected>
          <Stack.Protected guard={!loggedIn}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
        </Stack>
      </View>
      {showLaunch && <LaunchSplash onFinish={finishLaunch} />}
    </View>
  );
}
