import { useRouter } from "expo-router";
import { ScrollView, Text, View } from "react-native";

import { Breadcrumbs } from "../components/Breadcrumbs";
import { IconButton } from "../components/IconButton";
import { BackIcon } from "../components/icons";
import { ScreenHeader } from "../components/ScreenHeader";
import { SkyBackground } from "../components/SkyBackground";
import { colors } from "../constants/colors";
import { radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";

type Section = { heading?: string; text: string };

export function SettingsInfoScreen({ title, sections }: { title: string; sections: Section[] }) {
  const router = useRouter();
  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <SkyBackground />
      <ScreenHeader title={title} wrapTitle left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />} />
      <Breadcrumbs />
      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl }}>
        <View style={{ padding: spacing.md, gap: spacing.lg, backgroundColor: colors.card, borderRadius: radius.md }}>
          {sections.map(({ heading, text }) => (
            <View key={heading ?? text} style={{ gap: spacing.xxs }}>
              {heading && <Text accessibilityRole="header" style={typography.title}>{heading}</Text>}
              <Text style={typography.bodySmall}>{text}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
