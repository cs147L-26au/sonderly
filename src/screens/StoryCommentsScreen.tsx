/**
 * Comments: a story's one thread. Every comment on the story, from everyone,
 * oldest first like a group chat (src/components/ThreadMessage.tsx), with
 * the prompt at the top and Reply to this story at the bottom (the reply
 * screen, src/screens/ReplyScreen.tsx). Reply under a comment answers that
 * one: your reply quotes it (tap the quote to jump to it) and its author is
 * told. There are no separate conversations under single comments: every
 * reply is a new comment in this thread.
 *
 * The same page for every story, wherever it's opened from: Comment on a
 * story page (Your Stories or Explore), the red badge on a star, or a row on
 * the Notifications page. Opening it marks your notifications about the
 * story read.
 */
import { useFocusEffect, useLocalSearchParams, useRouter, useSegments } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Text, View } from "react-native";

import { Breadcrumbs } from "../components/Breadcrumbs";
import { useDialog } from "../components/Dialog";
import { IconButton } from "../components/IconButton";
import { BackIcon } from "../components/icons";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { SkyBackground } from "../components/SkyBackground";
import { Message } from "../components/ThreadMessage";
import { colors } from "../constants/colors";
import { radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";
import { deleteComment } from "../data/comments";
import { getStoryThread, markStoryThreadRead, type StoryThread, type ThreadMessage } from "../data/threads";
import { useUserId } from "../lib/auth";

export default function StoryCommentsScreen() {
  const router = useRouter();
  const userId = useUserId();
  const { id } = useLocalSearchParams<{ id: string }>();
  const inExplore = useSegments().includes("explore" as never);
  // undefined = loading, null = the story was deleted
  const [thread, setThread] = useState<StoryThread | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<FlatList<ThreadMessage>>(null);
  /** How many messages the list last scrolled to the end for. */
  const shownCount = useRef(0);

  const load = useCallback(
    () =>
      getStoryThread(id)
        .then((t) => {
          setThread(t);
          setError(null);
          // Seen: your notifications about this story (comments on yours, replies to you).
          if (t) markStoryThreadRead(id, userId).catch((e: Error) => console.warn(e.message));
        })
        .catch((e: Error) => setError(e.message)),
    [id, userId],
  );

  // Reload each time the page is opened, e.g. back from posting a reply.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  /** Shows a transcript you just fixed, without reloading the page. */
  const showFixedTranscript = (messageId: string, transcript: string) =>
    setThread(
      (t) =>
        t && {
          ...t,
          messages: t.messages.map((m) =>
            m.id === messageId ? { ...m, transcript, transcriptStatus: "ready" as const } : m,
          ),
        },
    );

  const dialog = useDialog();
  /** Asks first, then deletes one of your messages and takes it off the list. */
  const confirmDelete = async (message: ThreadMessage) => {
    const ok = await dialog.confirm({
      title: "Delete your message?",
      message:
        message.kind === "voice"
          ? "Your voice message and its recording will be removed for everyone. This can't be undone."
          : "It will be removed for everyone. This can't be undone.",
      confirmLabel: "Delete",
    });
    if (!ok) return;
    // Take it off right away; reload to put things right if deleting fails.
    setThread((t) =>
      t
        ? {
            ...t,
            messages: t.messages
              .filter((m) => m.id !== message.id)
              // Messages that quoted it lose the quote, like in the database.
              .map((m) => (m.replyToId === message.id ? { ...m, replyToId: null } : m)),
          }
        : t,
    );
    try {
      await deleteComment(message.id);
    } catch (e) {
      dialog.notify("Couldn't delete your message", e instanceof Error ? e.message : String(e));
    }
    load(); // also picks up anything removed with it
  };

  const messages = thread?.messages ?? [];
  /** Where each message is, for quotes. */
  const indexOf = new Map(messages.map((m, i) => [m.id, i]));
  const mineStory = thread?.storyAuthorId === userId;

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      <ScreenHeader
        title="Comments"
        crumb="Comments"
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
      />

      <View style={{ flex: 1 }}>
        <Breadcrumbs />

        {thread ? (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.md, gap: spacing.md }}
            // Keep the newest comment in view as they load or get posted (not
            // when one changes size, e.g. opening its transcript).
            onContentSizeChange={() => {
              if (messages.length === shownCount.current) return;
              shownCount.current = messages.length;
              listRef.current?.scrollToEnd({ animated: false });
            }}
            onScrollToIndexFailed={({ index, averageItemLength }) => {
              // Not laid out yet: get close, then try again.
              listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: true });
              setTimeout(() => listRef.current?.scrollToIndex({ index, viewPosition: 0.3 }), 250);
            }}
            ListHeaderComponent={
              <View
                style={{
                  backgroundColor: colors.card,
                  borderRadius: radius.md,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.md,
                  gap: spacing.xxs,
                }}
              >
                <Text style={typography.caption}>
                  {mineStory ? "On your story" : `On @${thread.storyAuthorUsername}'s story`}
                </Text>
                <Text style={typography.body}>{thread.storyQuestion}</Text>
              </View>
            }
            ListEmptyComponent={
              <Text style={[typography.body, { textAlign: "center", opacity: 0.8, marginTop: spacing.xl }]}>
                {mineStory ? "No comments yet." : "No comments yet. Be the first to reply."}
              </Text>
            }
            renderItem={({ item }) => {
              const quoted = item.replyToId ? indexOf.get(item.replyToId) : undefined;
              return (
                <Message
                  message={item}
                  mine={item.authorId === userId}
                  isComment
                  quote={quoted === undefined ? undefined : messages[quoted]}
                  quoteIsMine={quoted !== undefined && messages[quoted].authorId === userId}
                  onQuotePress={
                    quoted === undefined
                      ? undefined
                      : () => listRef.current?.scrollToIndex({ index: quoted, viewPosition: 0.3 })
                  }
                  // Answer this comment in particular: your reply quotes it.
                  onReply={() =>
                    router.push({
                      pathname: inExplore ? "/explore/reply/[id]" : "/reply/[id]",
                      params: { id, replyToId: item.id },
                    })
                  }
                  onTranscriptFixed={
                    item.authorId === userId ? (transcript) => showFixedTranscript(item.id, transcript) : undefined
                  }
                  onDelete={item.authorId === userId ? () => confirmDelete(item) : undefined}
                />
              );
            }}
          />
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
            {error || thread === null ? (
              <Text style={[typography.body, { textAlign: "center" }]}>{error ?? "This story isn't here anymore."}</Text>
            ) : (
              <ActivityIndicator color={colors.daffodil} />
            )}
          </View>
        )}
      </View>

      {/* Adds a comment to this thread (on your own story too). */}
      {thread && (
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.sm }}>
          <PrimaryButton
            label="Reply to this story"
            color={colors.blush}
            textColor={colors.white}
            onPress={() => router.push({ pathname: inExplore ? "/explore/reply/[id]" : "/reply/[id]", params: { id } })}
          />
        </View>
      )}
    </View>
  );
}
