import { useLocalSearchParams, useRouter } from "expo-router";
import { Image, Text, View } from "react-native";

import { IconButton } from "../../components/IconButton";
import { BackIcon } from "../../components/icons";
import { ScreenHeader } from "../../components/ScreenHeader";
import { SkyBackground } from "../../components/SkyBackground";
import { colors } from "../../constants/colors";
import { spacing } from "../../constants/spacing";
import { typography } from "../../constants/typography";

/**
 * A person's Galaxy, opened by tapping their galaxy on Explore.
 * Placeholder until Chunk 4: getGalaxy(id) will load their stories here.
 */
export default function GalaxyScreen() {
  const router = useRouter();
  const { name } = useLocalSearchParams<{ id: string; name?: string }>();

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <ScreenHeader
        title={name ?? "Galaxy"}
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
      />
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.xxl }}>
        <SkyBackground />
        <Image
          source={require("../../../assets/galaxy.png")}
          style={{ width: 120, height: 198 }}
          accessibilityIgnoresInvertColors
        />
        <Text style={[typography.body, { textAlign: "center", opacity: 0.8 }]}>
          Their stories will appear here soon.
        </Text>
      </View>
    </View>
  );
}
