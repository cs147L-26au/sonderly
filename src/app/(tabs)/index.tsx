import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { colors } from "../../constants/colors";
import { spacing } from "../../constants/spacing";
import { typography } from "../../constants/typography";
import { logOut } from "../../data/auth";
import { getMyProfile, type Profile } from "../../data/profiles";
import { useUserId } from "../../lib/auth";

// Temporary "Your Stories" screen: shows who's logged in, with a log-out
// button for testing. Replace with the real Your Stories screen.
export default function YourStoriesScreen() {
  const userId = useUserId();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMyProfile(userId)
      .then((p) => (p ? setProfile(p) : setError("No profile found for this account.")))
      .catch((e: Error) => setError(e.message));
  }, [userId]);

  async function handleLogOut() {
    try {
      await logOut(); // the app switches back to the login screen automatically
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.md,
        padding: spacing.md,
        backgroundColor: colors.plum,
      }}
    >
      {!profile && !error && <ActivityIndicator color={colors.daffodil} />}
      {profile && <Text style={typography.h2}>Welcome, @{profile.username}</Text>}
      {error && <Text style={[typography.body, { color: colors.daffodil, textAlign: "center" }]}>{error}</Text>}
      <Pressable onPress={handleLogOut} accessibilityRole="button" hitSlop={12}>
        <Text style={[typography.button, { color: colors.blush }]}>Log out</Text>
      </Pressable>
    </View>
  );
}
