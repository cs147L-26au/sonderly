/**
 * Notifications: every comment on any of your stories, and every reply to
 * you in a conversation under a comment, newest first. Opened from the bell on
 * Your Stories.
 *
 * Looks like one story's Notifications page (src/screens/StoryCommentsScreen.tsx)
 * but without a prompt at the top; instead each row says which story it's on,
 * under "@name left you a comment!". Same rows, read / unread states and tap
 * to open (src/components/CommentList.tsx).
 */
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { CommentList } from "../components/CommentList";
import { IconButton } from "../components/IconButton";
import { BackIcon } from "../components/icons";
import { ScreenHeader } from "../components/ScreenHeader";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { SkyBackground } from "../components/SkyBackground";
import { colors } from "../constants/colors";
import { spacing } from "../constants/spacing";
import { typography } from "../constants/typography";
import { getMyCommentNotifications, type StoryComment } from "../data/notifications";
import { useUserId } from "../lib/auth";
import { TourTarget } from "../lib/tour";

export default function NotificationsScreen() {
  const router = useRouter();
  const userId = useUserId();
  // null = loading
  const [comments, setComments] = useState<StoryComment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      getMyCommentNotifications(userId)
        .then((c) => {
          setComments(c);
          setError(null);
        })
        .catch((e: Error) => setError(e.message)),
    [userId],
  );

  // Reload each time the page is opened, so new comments show up.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const setRead = (commentId: string, read: boolean) =>
    setComments((list) => list && list.map((c) => (c.id === commentId ? { ...c, unread: !read } : c)));

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      <ScreenHeader
        title="Notifications"
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
      />

      <View style={{ flex: 1 }}>
        <Breadcrumbs />

        {comments ? (
          <TourTarget id="notifications-list" style={{ flex: 1 }}>
          <CommentList
            comments={comments}
            onReadChange={setRead}
            showStory
            emptyText="When someone comments on one of your stories or replies to you, it'll show up here."
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load().finally(() => setRefreshing(false));
            }}
          />
          </TourTarget>
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
            {error ? (
              <Text style={[typography.body, { textAlign: "center" }]}>{error}</Text>
            ) : (
              <ActivityIndicator color={colors.daffodil} />
            )}
          </View>
        )}
      </View>
    </View>
  );
}
