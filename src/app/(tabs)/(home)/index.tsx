import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { SkyTopicFilter, topicsParam, useSkyTopics } from "../../../components/FilterChips";
import { IconButton } from "../../../components/IconButton";
import { NotificationIcon, SaveIcon, SettingsIcon } from "../../../components/icons";
import { ScreenHeader } from "../../../components/ScreenHeader";
import { SkyBackground } from "../../../components/SkyBackground";
import { StorySky } from "../../../components/StorySky";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { typography } from "../../../constants/typography";
import { getUnreadCommentCounts } from "../../../data/notifications";
import { getSkyStories, type SkyStory } from "../../../data/stories";
import { useUserId } from "../../../lib/auth";
import { TourTarget, useTourDataVersion } from "../../../lib/tour";

/** Your Stories (Journey A step 2): each of the user's stories is a star. */
export default function YourStoriesScreen() {
  const router = useRouter();
  const userId = useUserId();
  // Changes when the tour adds @sonderly's comment, so the bell's dot appears.
  const tourData = useTourDataVersion();
  const [stories, setStories] = useState<SkyStory[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Unread comments per story, for the red badges on the stars. */
  const [unread, setUnread] = useState<Record<string, number>>({});
  const hasUnread = Object.keys(unread).length > 0;
  const topics = useSkyTopics(stories);

  // Reload whenever the tab is opened, so a newly posted story shows up, and
  // badges update after reading comments.
  useFocusEffect(
    useCallback(() => {
      setError(null);
      getSkyStories(userId)
        .then(setStories)
        .catch((e: Error) => setError(e.message));
      // Badges are extra: if they don't load, still show the stars.
      getUnreadCommentCounts(userId)
        .then(setUnread)
        .catch((e: Error) => console.warn(e.message));
    }, [userId, tourData]),
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      <ScreenHeader
        title="Your Stories"
        wrapTitle
        sideWidth={88}
        left={
          <TourTarget id="home-bell">
            <IconButton
              icon={NotificationIcon}
              label={hasUnread ? "Notifications, new comments or replies" : "Notifications"}
              onPress={() => router.push("/activity")}
            />
            {hasUnread && (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: 10,
                  right: 10,
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: colors.red,
                  borderWidth: 1.5,
                  borderColor: colors.plum,
                }}
              />
            )}
          </TourTarget>
        }
        right={
          <View style={{ flexDirection: "row" }}>
            <TourTarget id="home-saved">
              <IconButton
                icon={SaveIcon}
                label="Saved stories"
                onPress={() =>
                  router.push({
                    pathname: "/saved",
                    params: { topics: topicsParam(topics.selected) },
                  })
                }
              />
            </TourTarget>

            <IconButton
              icon={SettingsIcon}
              label="Settings"
              onPress={() => router.push("/settings")}
            />
          </View>
        }
      />

      <TourTarget id="home-sky" style={{ flex: 1 }}>
        {error ? (
          <Message text={error} />
        ) : stories === null ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator color={colors.daffodil} />
          </View>
        ) : (
          <>
            <SkyTopicFilter {...topics} />
            <StorySky
              personId={userId}
              highlightThemes={topics.selected}
              stories={stories}
              storyRoute="/story/[id]"
              badges={unread}
              onBadgePress={(id) => router.push({ pathname: "/comments/[id]", params: { id } })}
              emptyText="Your stars will appear here once you share a story."
            />
          </>
        )}
      </TourTarget>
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
