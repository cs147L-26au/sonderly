import { useNavigation, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  View,
} from "react-native";

import { Breadcrumbs } from "../../../components/Breadcrumbs";
import { FormError } from "../../../components/FormError";
import { IconButton } from "../../../components/IconButton";
import { BackIcon } from "../../../components/icons";
import { PrimaryButton } from "../../../components/PrimaryButton";
import { ScreenHeader } from "../../../components/ScreenHeader";
import { SkyBackground } from "../../../components/SkyBackground";
import { TextField } from "../../../components/TextField";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import {
  getMyProfile,
  updateUsername,
  usernameProblem,
  UsernameTakenError,
} from "../../../data/profiles";
import { useUserId } from "../../../lib/auth";
import { useUnsavedSettings } from "../../../lib/useUnsavedSettings";

export default function UsernameScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const userId = useUserId();

  const [username, setUsername] = useState("");
  const [originalUsername, setOriginalUsername] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getMyProfile(userId)
      .then((profile) => {
        if (!active) return;
        if (!profile) {
          setLoadFailed(true);
          return;
        }
        setUsername(profile.username);
        setOriginalUsername(profile.username);
      })
      .catch(() => { if (active) setLoadFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, loadAttempt]);

  const problem = usernameProblem(username);
  const changed =
    username.trim().toLowerCase() !== originalUsername;

  useUnsavedSettings(changed, saving, () => setUsername(originalUsername));

  const saveUsername = async () => {
    if (!changed || problem || saving) return;
    setSaveError("");
    try {
      setSaving(true);

      const profile = await updateUsername(userId, username);

      setUsername(profile.username);
      setOriginalUsername(profile.username);

      if (navigation.isFocused()) Alert.alert(
        "Username updated",
        `Your username is now @${profile.username}.`,
        [{ text: "OK", onPress: () => router.back() }],
      );
    } catch (e) {
      setSaveError(e instanceof UsernameTakenError ? e.message : "Couldn't update your username. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <SkyBackground />

      <ScreenHeader
        title="Username"
        left={
          <IconButton
            icon={BackIcon}
            label="Back"
            onPress={() => router.back()}
          />
        }
      />

      <Breadcrumbs />

      {loading ? (
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ActivityIndicator color={colors.daffodil} />
        </View>
      ) : loadFailed ? (
        <View style={{ padding: spacing.md, gap: spacing.sm }}>
          <FormError message="Couldn't load your username." />
          <PrimaryButton label="Try again" onPress={() => {
            setLoadFailed(false);
            setLoading(true);
            setLoadAttempt((attempt) => attempt + 1);
          }} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: spacing.xxl,
            gap: spacing.lg,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <TextField
            label="Username"
            prefix="@"
            value={username}
            onChangeText={(value) => { setUsername(value); setSaveError(""); }}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!saving}
            maxLength={20}
            message={
              problem
                ? problem
                : "3–20 characters. Lowercase letters, numbers, underscores, and periods."
            }
            error={Boolean(problem)}
          />

          {saveError ? <FormError message={saveError} /> : null}
          <PrimaryButton
            label="Save"
            onPress={saveUsername}
            disabled={!changed || Boolean(problem)}
            loading={saving}
          />
        </ScrollView>
      )}
    </View>
  );
}
