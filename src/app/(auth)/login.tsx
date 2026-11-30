import { Link } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AuthBackButton } from "../../components/AuthBackButton";
import { FormError } from "../../components/FormError";
import { PrimaryButton } from "../../components/PrimaryButton";
import { SkyBackground } from "../../components/SkyBackground";
import { TextField } from "../../components/TextField";
import { colors } from "../../constants/colors";
import { spacing } from "../../constants/spacing";
import { fonts, typography } from "../../constants/typography";
import { logIn } from "../../data/auth";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const canSubmit = email.trim().length > 0 && password.length > 0;

  async function submit() {
    if (!canSubmit || loading) return;
    setLoading(true);
    setError(null);
    try {
      await logIn(email, password);
      // Success: the app switches to the tabs automatically.
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <SkyBackground />
      <AuthBackButton />
      <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            padding: spacing.md,
            // Room for the Back button in the top left.
            paddingTop: spacing.xxl + spacing.md,
            gap: spacing.lg,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ gap: spacing.xs }}>
            <Text style={typography.header} accessibilityRole="header">
              Welcome back
            </Text>
            <Text style={[typography.body, { color: colors.mutedText }]}>Log in to hear and share stories.</Text>
          </View>

          <View style={{ gap: spacing.md }}>
            <TextField
              label="Email"
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                setError(null);
              }}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
            />
            <TextField
              label="Password"
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                setError(null);
              }}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={submit}
            />
          </View>

          {error && <FormError message={error} />}

          <View style={{ gap: spacing.md }}>
            <PrimaryButton label="Log in" onPress={submit} disabled={!canSubmit} loading={loading} color={colors.blush} />
            <Text style={[typography.body, { textAlign: "center" }]}>
              New here?{" "}
              <Link href="/signup" replace style={{ color: colors.blush, fontFamily: fonts.semiBold }}>
                Create an account
              </Link>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
