import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors } from "../constants/colors";
import { minTouchTarget, radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";
import {
  createProfile,
  isUsernameAvailable,
  UsernameTakenError,
  usernameProblem,
} from "../data/profiles";
import { ensureSignedIn } from "../lib/supabase";

// First-launch screen: the user picks the username everyone will see.
export default function UsernameScreen() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Only show the format hint once they've typed something.
  const formatProblem = username.length > 0 ? usernameProblem(username) : null;
  const canSubmit = username.length > 0 && !formatProblem && !saving;

  async function submit() {
    if (!canSubmit) return;
    setSaving(true);
    setError(null);
    try {
      if (!(await isUsernameAvailable(username))) throw new UsernameTakenError(username);
      const userId = await ensureSignedIn();
      await createProfile(userId, username);
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  const message = error ?? formatProblem;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.plum }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1, justifyContent: "center", padding: spacing.md, gap: spacing.lg }}
      >
        <View style={{ gap: spacing.xs }}>
          <Text style={typography.h1}>Pick a username</Text>
          <Text style={[typography.body, { color: colors.blush }]}>
            This is the only name people will see on your stories and comments.
            Don't use your real name.
          </Text>
        </View>

        <View style={{ gap: spacing.xs }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: colors.white,
              borderRadius: radius.sm,
              paddingHorizontal: spacing.md,
              minHeight: minTouchTarget + 4,
            }}
          >
            <Text style={[typography.body, { color: colors.dusk }]}>@</Text>
            <TextInput
              value={username}
              onChangeText={(text) => {
                setUsername(text.toLowerCase().trim());
                setError(null);
              }}
              onSubmitEditing={submit}
              placeholder="spicynoodle"
              placeholderTextColor={colors.dusk}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              maxLength={20}
              returnKeyType="done"
              accessibilityLabel="Username"
              style={[typography.body, { flex: 1, color: colors.spaceGray, paddingVertical: spacing.sm }]}
            />
          </View>
          <Text style={[typography.body, { color: message ? colors.daffodil : colors.blush }]}>
            {message ?? "3–20 characters: lowercase letters, numbers, _ and ."}
          </Text>
        </View>

        <Pressable
          onPress={submit}
          disabled={!canSubmit}
          accessibilityRole="button"
          style={({ pressed }) => ({
            backgroundColor: colors.daffodil,
            borderRadius: radius.full,
            minHeight: minTouchTarget + 4,
            alignItems: "center",
            justifyContent: "center",
            opacity: !canSubmit ? 0.5 : pressed ? 0.8 : 1,
          })}
        >
          {saving ? (
            <ActivityIndicator color={colors.plum} />
          ) : (
            <Text style={[typography.button, { color: colors.plum }]}>Continue</Text>
          )}
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
