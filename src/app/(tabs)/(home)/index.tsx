import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { IconButton } from "../../../components/IconButton";
import { NotificationIcon, SaveIcon } from "../../../components/icons";
import { ScreenHeader } from "../../../components/ScreenHeader";
import { SkyBackground } from "../../../components/SkyBackground";
import { StorySky } from "../../../components/StorySky";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { typography } from "../../../constants/typography";
import { logOut } from "../../../data/auth";
import { getSkyStories, type SkyStory } from "../../../data/stories";
import { useUserId } from "../../../lib/auth";

/** Your Stories (Journey A step 2): each of the user's stories is a star. */
export default function YourStoriesScreen() {
  const router = useRouter();
  const userId = useUserId();
  const [stories, setStories] = useState<SkyStory[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reload whenever the tab is opened, so a newly posted story shows up.
  useFocusEffect(
    useCallback(() => {
      setError(null);
      getSkyStories(userId)
        .then(setStories)
        .catch((e: Error) => setError(e.message));
    }, [userId]),
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      <ScreenHeader
        title="Your Stories"
        left={<IconButton icon={NotificationIcon} label="Activity" onPress={() => router.push("/activity")} />}
        right={<IconButton icon={SaveIcon} label="Saved stories" onPress={() => router.push("/saved")} />}
      />

      <View style={{ flex: 1 }}>
        <SkyBackground />

        {error ? (
          <Message text={error} />
        ) : stories === null ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator color={colors.daffodil} />
          </View>
        ) : (
          <StorySky
            personId={userId}
            stories={stories}
            storyRoute="/story/[id]"
            emptyText="Your stars will appear here once you share a story."
          />
        )}

        {/* TEMPORARY for testing: remove once there's a settings screen */}
        <Pressable
          onPress={() => logOut().catch((e: Error) => setError(e.message))}
          accessibilityRole="button"
          hitSlop={12}
          style={{ position: "absolute", bottom: spacing.md, alignSelf: "center" }}
        >
          <Text style={[typography.button, { color: colors.blush }]}>Log out</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Message({ text }: { text: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
      <Text style={[typography.body, { textAlign: "center" }]}>{text}</Text>
    </View>
  );
}
