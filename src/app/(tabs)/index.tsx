import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";

import { IconButton } from "../../components/IconButton";
import { NotificationIcon, SaveIcon, StarIcon } from "../../components/icons";
import { ScreenHeader } from "../../components/ScreenHeader";
import { SkyBackground } from "../../components/SkyBackground";
import { colors } from "../../constants/colors";
import { spacing } from "../../constants/spacing";
import { typography } from "../../constants/typography";
import { logOut } from "../../data/auth";
import { getMyStories, type Story } from "../../data/stories";
import { useUserId } from "../../lib/auth";

const STAR_SIZE = 72; // glow star; the visible star is a bit smaller than this box
const ROW_HEIGHT = 170; // vertical gap between stars
// Where each star sits across the screen (0 = left edge, 1 = right edge).
// Repeats every 6 stories so the constellation zigzags like the med-fi.
const X_PATTERN = [0.68, 0.1, 0.68, 0.32, 0.8, 0.14];

/** Your Stories (Journey A step 2): each of the user's stories is a star. */
export default function YourStoriesScreen() {
  const router = useRouter();
  const userId = useUserId();
  const [stories, setStories] = useState<Story[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(0);

  // Reload whenever the tab is opened, so a newly posted story shows up.
  useFocusEffect(
    useCallback(() => {
      setError(null);
      getMyStories(userId)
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

      <View style={{ flex: 1 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <SkyBackground />

        {error ? (
          <Message text={error} />
        ) : stories === null ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator color={colors.daffodil} />
          </View>
        ) : stories.length === 0 ? (
          <Message text="Your stars will appear here once you share a story." />
        ) : (
          <ScrollView
            contentContainerStyle={{ height: spacing.xxl * 2 + stories.length * ROW_HEIGHT }}
            showsVerticalScrollIndicator={false}
          >
            {stories.map((story, i) => (
              <View
                key={story.id}
                accessible
                accessibilityLabel={`Your story from ${new Date(story.created_at).toLocaleDateString()}`}
                style={{
                  position: "absolute",
                  top: spacing.xxl + i * ROW_HEIGHT,
                  left: X_PATTERN[i % X_PATTERN.length] * Math.max(width - STAR_SIZE, 0),
                }}
              >
                {/* TODO (S1-18): make this a Pressable that opens the story player */}
                <StarIcon size={STAR_SIZE} glow />
              </View>
            ))}
          </ScrollView>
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
