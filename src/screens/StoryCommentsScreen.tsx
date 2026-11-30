/**
 * Notifications for one of your stories: its prompt, then everyone's comments
 * on it, newest first. Opened from the red badge on a star in Your Stories.
 * The rows (read / unread, tap to open) are src/components/CommentList.tsx,
 * shared with the all-stories Notifications page (src/screens/NotificationsScreen.tsx).
 * Each comment shows how many replies it has, and opens its conversation.
 */
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { CommentList } from "../components/CommentList";
import { IconButton } from "../components/IconButton";
import { BackIcon } from "../components/icons";
import { ScreenHeader } from "../components/ScreenHeader";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { SkyBackground } from "../components/SkyBackground";
import { colors } from "../constants/colors";
import { radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";
import { getStoryComments, type StoryComments } from "../data/notifications";
import { useUserId } from "../lib/auth";

export default function StoryCommentsScreen() {
  const router = useRouter();
  const userId = useUserId();
  const { id } = useLocalSearchParams<{ id: string }>();
  // undefined = loading, null = the story was deleted
  const [data, setData] = useState<StoryComments | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      getStoryComments(id, userId)
        .then((d) => {
          setData(d);
          setError(null);
        })
        .catch((e: Error) => setError(e.message)),
    [id, userId],
  );

  // Reload each time the page is opened, e.g. back from a conversation.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const setRead = (commentId: string, read: boolean) =>
    setData((d) =>
      d ? { ...d, comments: d.comments.map((c) => (c.id === commentId ? { ...c, unread: !read } : c)) } : d,
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      <ScreenHeader
        title="Notifications"
        crumb="Comments"
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
      />

      <View style={{ flex: 1 }}>
        <Breadcrumbs />

        {data ? (
          <CommentList
            comments={data.comments}
            onReadChange={setRead}
            emptyText="No comments yet."
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load().finally(() => setRefreshing(false));
            }}
            header={
              <View
                style={{
                  backgroundColor: colors.card,
                  borderRadius: radius.md,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.lg,
                  marginBottom: spacing.md,
                }}
              >
                <Text style={typography.body}>{data.question}</Text>
              </View>
            }
          />
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
            {error || data === null ? (
              <Text style={[typography.body, { textAlign: "center" }]}>{error ?? "This story isn't here anymore."}</Text>
            ) : (
              <ActivityIndicator color={colors.daffodil} />
            )}
          </View>
        )}
      </View>
    </View>
  );
}
