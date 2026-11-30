/**
 * A list of comments on your stories, as rows in the style of the
 * Notifications mock. Used by both notifications pages: one story's (with its
 * prompt above the list) and all your stories' (opened from the bell).
 *
 * Each row reads "@name left you a comment!" next to an avatar. Unread rows
 * are brighter, with a red dot on the top-right corner; read rows are dimmer.
 * Tapping a row marks it read and opens it: the text of a written comment, or
 * a player for a voice comment. One voice comment plays at a time. Once it's
 * started, drag along its progress line to scrub.
 *
 * An open comment from someone else has a Reply button (the reply screen,
 * src/screens/ReplyScreen.tsx, voice or written), or View conversation once
 * it has replies (src/screens/CommentThreadScreen.tsx). On the
 * all-stories page, replies to you are rows too ("@name replied to you!");
 * tapping one marks it read and opens its conversation.
 */
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useFocusEffect, useRouter, useSegments } from "expo-router";
import { useCallback, useEffect, useState, type ReactElement } from "react";
import { FlatList, LayoutAnimation, Pressable, RefreshControl, Text, View } from "react-native";

import { CommentIcon, PauseIcon, PlayIcon, UserIcon } from "./icons";
import { ScrubBar } from "./ScrubBar";
import { colors } from "../constants/colors";
import { iconSize, minTouchTarget, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import { markNotificationRead, type StoryComment } from "../data/notifications";
import { shortDate } from "../lib/dates";

/** Unread rows: the card color, nearly solid. Read rows: the same, mostly see-through. */
const UNREAD_BACKGROUND = "rgba(117, 80, 111, 0.85)";
const READ_BACKGROUND = "rgba(117, 80, 111, 0.35)";
const AVATAR_SIZE = 40;
const DOT_SIZE = 12;
const PLAY_SIZE = 40;

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

type Props = {
  comments: StoryComment[];
  /** Called when a comment is marked read (or back to unread if saving that fails). */
  onReadChange: (commentId: string, read: boolean) => void;
  /** Shown above the list, e.g. the story's prompt. */
  header?: ReactElement;
  /** Show which story each comment is on (for the all-stories page). */
  showStory?: boolean;
  emptyText: string;
  refreshing: boolean;
  onRefresh: () => void;
};

export function CommentList({ comments, onReadChange, header, showStory, emptyText, refreshing, onRefresh }: Props) {
  const router = useRouter();
  const inExplore = useSegments().includes("explore" as never);
  const [openId, setOpenId] = useState<string | null>(null);

  // One player for the list, so only one voice comment plays at a time.
  const player = useAudioPlayer(null, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);
  useFocusEffect(useCallback(() => () => player.pause(), [player]));
  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      player.seekTo(0);
    }
  }, [status.didJustFinish, player]);

  const togglePlay = (comment: StoryComment) => {
    if (!comment.audioUrl) return;
    if (playingId === comment.id) {
      if (status.playing) player.pause();
      else player.play();
      return;
    }
    player.replace({ uri: comment.audioUrl });
    player.play();
    setPlayingId(comment.id);
  };

  const openThread = (commentId: string) =>
    router.push({ pathname: inExplore ? "/explore/thread/[id]" : "/thread/[id]", params: { id: commentId } });
  /** Record or write the first reply to a comment, then see its conversation. */
  const reply = (comment: StoryComment) =>
    router.push({
      pathname: inExplore ? "/explore/reply/[id]" : "/reply/[id]",
      params: { id: comment.storyId, commentId: comment.id, openThread: "1" },
    });

  const open = (comment: StoryComment) => {
    if (comment.replyTo) {
      // A reply to you: straight to its conversation.
      openThread(comment.replyTo);
    } else {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setOpenId((current) => (current === comment.id ? null : comment.id));
    }
    if (comment.unread && comment.notificationId) {
      // Show it as read right away; put it back if saving fails.
      onReadChange(comment.id, true);
      markNotificationRead(comment.notificationId).catch((e: Error) => {
        console.warn(e.message);
        onReadChange(comment.id, false);
      });
    }
  };

  return (
    <FlatList
      data={comments}
      keyExtractor={(c) => c.id}
      contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.md, gap: spacing.sm }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.daffodil} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <Text style={[typography.body, { textAlign: "center", opacity: 0.8, marginTop: spacing.xl }]}>{emptyText}</Text>
      }
      renderItem={({ item }) => (
        <CommentRow
          comment={item}
          isMine={!item.notificationId}
          showStory={!!showStory}
          open={openId === item.id}
          onPress={() => open(item)}
          // No replies yet: straight to replying. Otherwise see the conversation first.
          onOpenThread={() => (item.replyCount > 0 ? openThread(item.id) : reply(item))}
          playing={playingId === item.id && status.playing}
          elapsed={playingId === item.id ? status.currentTime : 0}
          // Until this comment's file loads, show the length saved with it.
          duration={playingId === item.id && status.duration > 0 ? status.duration : (item.durationSeconds ?? 0)}
          onTogglePlay={() => togglePlay(item)}
          // Only the loaded comment can be scrubbed; others start with Play.
          onSeek={playingId === item.id ? (seconds) => player.seekTo(seconds) : undefined}
        />
      )}
    />
  );
}

type CommentRowProps = {
  comment: StoryComment;
  /** You left it yourself (on your own story). */
  isMine: boolean;
  showStory: boolean;
  open: boolean;
  onPress: () => void;
  /** Opens the conversation under this comment, or the reply screen if it has none yet. */
  onOpenThread: () => void;
  playing: boolean;
  elapsed: number;
  duration: number;
  onTogglePlay: () => void;
  /** Jump within the recording. Missing until it's been played. */
  onSeek?: (seconds: number) => void;
};

/** One comment: collapsed, "@name left you a comment!"; open, the comment itself. */
function CommentRow({
  comment,
  isMine,
  showStory,
  open,
  onPress,
  onOpenThread,
  playing,
  elapsed,
  duration,
  onTogglePlay,
  onSeek,
}: CommentRowProps) {
  const isReply = !!comment.replyTo;
  const unread = comment.unread || comment.newReplies > 0;
  const headline = isReply
    ? `${comment.authorUsername} replied to you!`
    : isMine
      ? "You left a comment"
      : `${comment.authorUsername} left you a comment!`;
  /** "2 replies · 1 new", under a comment that has a conversation. */
  const replies =
    !isReply && comment.replyCount > 0
      ? `${comment.replyCount} ${comment.replyCount === 1 ? "reply" : "replies"}` +
        (comment.newReplies > 0 ? ` · ${comment.newReplies} new` : "")
      : null;
  /** Where you're dragging the progress line to, if you are. */
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);
  const shown = scrubSeconds ?? elapsed;
  const story = showStory && comment.storyQuestion ? comment.storyQuestion : null;

  return (
    <View>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${unread ? "Unread. " : ""}${headline}${story ? ` On: ${story}` : ""}${replies ? `. ${replies}` : ""}`}
        accessibilityHint={isReply ? "Opens the conversation" : open ? "Closes the comment" : "Opens the comment"}
        accessibilityState={isReply ? undefined : { expanded: open }}
        style={({ pressed }) => ({
          backgroundColor: unread ? UNREAD_BACKGROUND : READ_BACKGROUND,
          borderRadius: radius.md,
          padding: spacing.sm,
          gap: spacing.sm,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View
            style={{
              width: AVATAR_SIZE,
              height: AVATAR_SIZE,
              borderRadius: AVATAR_SIZE / 2,
              backgroundColor: unread ? "rgba(255, 255, 255, 0.18)" : "rgba(255, 255, 255, 0.08)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UserIcon size={iconSize.sm + 2} color={colors.white} style={{ opacity: unread ? 1 : 0.6 }} />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                typography.bodySmall,
                { fontFamily: unread ? fonts.medium : fonts.regular, opacity: unread ? 1 : 0.65 },
              ]}
              numberOfLines={open ? undefined : 1}
            >
              {headline}
            </Text>
            {/* Which story it's on (all-stories page), and once open, what kind and when */}
            {story && (
              <Text style={[typography.caption, { opacity: unread ? 1 : 0.65 }]} numberOfLines={open ? undefined : 1}>
                {story}
              </Text>
            )}
            {replies && (
              <Text style={[typography.caption, { opacity: unread ? 1 : 0.65 }]}>{replies}</Text>
            )}
            {open && (
              <Text style={typography.caption}>
                {comment.kind === "voice" ? "Voice" : "Written"} · {shortDate(comment.createdAt)}
              </Text>
            )}
          </View>
        </View>

        {open &&
          (comment.kind === "text" ? (
            <Text style={[typography.bodySmall, { paddingHorizontal: spacing.xxs, paddingBottom: spacing.xxs }]}>
              {comment.body}
            </Text>
          ) : comment.audioUrl ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Pressable
                onPress={onTogglePlay}
                accessibilityRole="button"
                accessibilityLabel={playing ? "Pause voice comment" : "Play voice comment"}
                hitSlop={2}
                style={({ pressed }) => ({
                  width: PLAY_SIZE,
                  height: PLAY_SIZE,
                  borderRadius: PLAY_SIZE / 2,
                  backgroundColor: colors.blush,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                {playing ? (
                  <PauseIcon size={iconSize.sm} color={colors.white} fill={colors.white} />
                ) : (
                  <PlayIcon size={iconSize.sm} color={colors.white} fill={colors.white} style={{ marginLeft: 2 }} />
                )}
              </Pressable>
              <View style={{ flex: 1, gap: spacing.xxs }}>
                <ScrubBar
                  current={elapsed}
                  duration={duration}
                  onSeek={(seconds) => onSeek?.(seconds)}
                  onScrubChange={setScrubSeconds}
                  disabled={!onSeek}
                  accessibilityLabel="Voice comment"
                  step={5}
                />
                <Text
                  style={[typography.caption, { fontVariant: ["tabular-nums"] }]}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  {formatTime(shown)} / {formatTime(duration)}
                </Text>
              </View>
            </View>
          ) : (
            <Text style={typography.caption}>This recording isn't available right now.</Text>
          ))}

        {/* Write back to whoever left it (not on your own comments) */}
        {open && !isMine && (
          <Pressable
            onPress={onOpenThread}
            accessibilityRole="button"
            accessibilityLabel={comment.replyCount > 0 ? "View conversation" : `Reply to ${comment.authorUsername}`}
            style={({ pressed }) => ({
              alignSelf: "flex-start",
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.xs,
              minHeight: minTouchTarget,
              paddingHorizontal: spacing.md,
              borderRadius: radius.full,
              backgroundColor: colors.blush,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <CommentIcon size={iconSize.sm} color={colors.plum} />
            <Text style={[typography.button, { color: colors.plum }]}>
              {comment.replyCount > 0 ? "View conversation" : "Reply"}
            </Text>
          </Pressable>
        )}
      </Pressable>

      {/* Unread: a red dot on the top-right corner, as in the mock */}
      {unread && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: -DOT_SIZE / 3,
            right: -DOT_SIZE / 3,
            width: DOT_SIZE,
            height: DOT_SIZE,
            borderRadius: DOT_SIZE / 2,
            backgroundColor: colors.red,
          }}
        />
      )}
    </View>
  );
}
