import { useRouter } from "expo-router";
import { Image, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PrimaryButton } from "../../components/PrimaryButton";
import { SkyBackground } from "../../components/SkyBackground";
import { colors } from "../../constants/colors";
import { spacing } from "../../constants/spacing";
import { typography } from "../../constants/typography";

const LOGO = require("../../../assets/logo.png");
const LOGO_SIZE = 128;

/**
 * The first screen when logged out: logo, a one-line welcome, and two
 * choices. Both are always here, so nobody has to sign up to find Log in.
 * The guided tour starts after signing up (src/lib/tour.tsx).
 */
export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <SkyBackground />
      <SafeAreaView style={{ flex: 1, justifyContent: "center", padding: spacing.lg, gap: spacing.xxl }}>
        <View style={{ alignItems: "center", gap: spacing.sm }}>
          <Image
            source={LOGO}
            style={{ width: LOGO_SIZE, height: LOGO_SIZE, marginBottom: spacing.lg }}
            accessibilityLabel="Sonderly logo"
          />
          <Text style={[typography.header, { textAlign: "center" }]} accessibilityRole="header">
            Welcome to Sonderly
          </Text>
          <Text style={[typography.body, { textAlign: "center", color: colors.mutedText }]}>
            Wander into other people's stories.
          </Text>
        </View>

        <View style={{ gap: spacing.sm }}>
          <PrimaryButton label="Create account" onPress={() => router.push("/signup")} color={colors.blush} />
          <PrimaryButton
            label="I already have an account"
            onPress={() => router.push("/login")}
            color={colors.card}
            textColor={colors.white}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}
