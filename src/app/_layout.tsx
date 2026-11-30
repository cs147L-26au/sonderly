import {
  Montserrat_400Regular,
  Montserrat_500Medium,
  Montserrat_600SemiBold,
  useFonts,
} from "@expo-google-fonts/montserrat";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { colors } from "../constants/colors";
import { BreadcrumbProvider } from "../components/Breadcrumbs";
import { AuthProvider, useAuth } from "../lib/auth";

// Keep the splash screen up until the fonts are loaded and we know whether
// someone is logged in, so returning users never see a flash of the login
// screen (or of text in the wrong font).
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    // Needed for react-native-gesture-handler (used by ScrubBar) to work anywhere in the app.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        {/* Page names for the breadcrumbs under each top bar */}
        <BreadcrumbProvider>
          <RootNavigator />
        </BreadcrumbProvider>
      </AuthProvider>
    </GestureHandlerRootView>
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

  useEffect(() => {
    if (isReady) SplashScreen.hideAsync();
  }, [isReady]);

  if (!isReady) return null; // splash screen is still showing

  const loggedIn = session !== null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.plum } }}>
      <Stack.Protected guard={loggedIn}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={!loggedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}
