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
import { emailProblem, MIN_PASSWORD_LENGTH, passwordProblem, signUp } from "../../data/auth";
import { MAX_USERNAME_LENGTH, usernameProblem } from "../../data/profiles";

const VALID_MESSAGE = "Looks great!";

export default function SignUpScreen() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  // Each field updates as the person types: a muted hint while empty, an alert
  // icon with the problem as soon as they type something invalid, a check mark
  // with VALID_MESSAGE once it's valid (see src/components/TextField.tsx).
  const usernameIssue = username.length > 0 ? usernameProblem(username) : null;
  const usernameValid = username.length > 0 && !usernameIssue;

  const emailIssue = email.trim().length > 0 ? emailProblem(email) : null;
  const emailValid = email.trim().length > 0 && !emailIssue;

  const passwordIssue = password.length > 0 ? passwordProblem(password) : null;
  const passwordValid = password.length > 0 && !passwordIssue;

  // Only call it a mismatch once they've typed something that can't become the
  // password, so it doesn't flash an error while they're still typing it.
  const confirmIssue =
    confirmPassword.length > 0 && !password.startsWith(confirmPassword) ? "Passwords don't match." : null;
  const confirmValid = passwordValid && confirmPassword === password;

  const canSubmit = usernameValid && emailValid && passwordValid && confirmValid;

  async function submit() {
    if (!canSubmit || loading) return;
    setLoading(true);
    setError(null);
    try {
      const result = await signUp({ email, password, username });
      // signedIn: the app switches to the tabs automatically.
      if (result.status === "confirmEmail") {
        setCheckEmail(true);
        setLoading(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
    }
  }

  if (checkEmail) {
    // Only shown if email confirmation is turned on in Supabase.
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.plum, justifyContent: "center", padding: spacing.md, gap: spacing.md }}>
        <Text style={typography.header} accessibilityRole="header">
          Check your email
        </Text>
        <Text style={[typography.body, { color: colors.mutedText }]}>
          We sent a confirmation link to {email.trim()}. Open it, then come back and log in.
        </Text>
        <Link href="/login" replace style={[typography.button, { color: colors.blush }]}>
          Go to log in
        </Link>
      </SafeAreaView>
    );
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
              Create an account
            </Text>
            <Text style={[typography.body, { color: colors.mutedText }]}>
              Your username is the only name people will see. Don't use your real name.
            </Text>
          </View>

          <View style={{ gap: spacing.md }}>
            <TextField
              label="Username"
              prefix="@"
              value={username}
              onChangeText={(t) => {
                setUsername(t.toLowerCase().trim());
                setError(null);
              }}
              placeholder="spicynoodle"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username-new"
              textContentType="username"
              maxLength={MAX_USERNAME_LENGTH}
              message={
                usernameValid
                  ? VALID_MESSAGE
                  : (usernameIssue ?? `3–${MAX_USERNAME_LENGTH} characters: lowercase letters, numbers, _ and .`)
              }
              error={!!usernameIssue}
              valid={usernameValid}
            />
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
              message={emailValid ? VALID_MESSAGE : emailIssue ?? "Used to log in. Never shown to other people."}
              error={!!emailIssue}
              valid={emailValid}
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
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              message={passwordValid ? VALID_MESSAGE : passwordIssue ?? `At least ${MIN_PASSWORD_LENGTH} characters.`}
              error={!!passwordIssue}
              valid={passwordValid}
            />
            <TextField
              label="Confirm password"
              value={confirmPassword}
              onChangeText={(t) => {
                setConfirmPassword(t);
                setError(null);
              }}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={submit}
              message={confirmValid ? "Passwords match!" : confirmIssue ?? "Type your password again."}
              error={!!confirmIssue}
              valid={confirmValid}
            />
          </View>

          {error && <FormError message={error} />}

          <View style={{ gap: spacing.md }}>
            <PrimaryButton label="Create account" onPress={submit} disabled={!canSubmit} loading={loading} color={colors.blush} />
            <Text style={[typography.body, { textAlign: "center" }]}>
              Already have an account?{" "}
              <Link href="/login" replace style={{ color: colors.blush, fontFamily: fonts.semiBold }}>
                Log in
              </Link>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
