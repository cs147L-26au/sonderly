/**
 * Conversation: the back-and-forth under one comment on a story, between the
 * story's author and the person who left the comment.
 *
 * Opened from a comment's "Reply" / "View conversation" button on either
 * notifications page (src/components/CommentList.tsx), or from a "replied to
 * you" row on the all-stories one. The story's prompt is at the top, then the
 * comment (written, or a voice player), then the replies, oldest first, like
 * a chat: yours on the right in blush, theirs on the left. Voice messages get
 * a player, with a Transcript toggle under it to read what was said (see
 * supabase/migrations/..._comment_transcripts.sql). On your own, Edit next to
 * it fixes what the transcription got wrong (src/components/TranscriptEditor.tsx).
 *
 * Reply under a message answers that one: your reply shows a quote of it at
 * the top (tap the quote to jump to it). It opens the same reply screen
 * as replying to a story (src/screens/ReplyScreen.tsx), to record or write
 * one. Opening this page marks everything in it read.
 */
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useFocusEffect, useLocalSearchParams, useRouter, useSegments } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, LayoutAnimation, Pressable, Text, View } from "react-native";

import { IconButton } from "../components/IconButton";
import { BackIcon, PauseIcon, PlayIcon, ReplyIcon, TranscriptIcon, WriteIcon } from "../components/icons";
import { ScreenHeader } from "../components/ScreenHeader";
import { ScrubBar } from "../components/ScrubBar";
import { TranscriptEditor } from "../components/TranscriptEditor";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { SkyBackground } from "../components/SkyBackground";
import { colors } from "../constants/colors";
import { iconSize, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import { updateCommentTranscript } from "../data/comments";
import { getThread, markThreadRead, type Thread, type ThreadMessage } from "../data/threads";
import { useUserId } from "../lib/auth";
import { shortDate } from "../lib/dates";

/** Replies from the other person: the card color. Yours: blush. */
const THEIR_BUBBLE = colors.card;
const MY_BUBBLE = colors.blush;
const PLAY_SIZE = 40;

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function CommentThreadScreen() {
  const router = useRouter();
  const userId = useUserId();
  const { id } = useLocalSearchParams<{ id: string }>();
  // undefined = loading, null = the comment was deleted
  const [thread, setThread] = useState<Thread | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const inExplore = useSegments().includes("explore" as never);
  const listRef = useRef<FlatList<ThreadMessage>>(null);

  const load = useCallback(
    () =>
      getThread(id, userId)
        .then((t) => {
          setThread(t);
          setError(null);
          if (t) markThreadRead(t, userId).catch((e: Error) => console.warn(e.message));
        })
        .catch((e: Error) => setError(e.message)),
    [id, userId],
  );

  // Reload each time the page is opened, so new replies show up.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  /** Shows a transcript you just fixed, without reloading the page. */
  const showFixedTranscript = (messageId: string, transcript: string) => {
    const fix = (m: ThreadMessage) =>
      m.id === messageId ? { ...m, transcript, transcriptStatus: "ready" as const } : m;
    setThread((t) => t && { ...t, comment: fix(t.comment), replies: t.replies.map(fix) });
  };

  /** The comment, then the replies, oldest first. */
  const messages = thread ? [thread.comment, ...thread.replies] : [];
  /** Where each message is in `messages`, for quotes. */
  const indexOf = new Map(messages.map((m, i) => [m.id, i]));
  /** How many messages the list last scrolled to the end for. */
  const shownCount = useRef(0);

  /** Opens the reply screen, answering `message` (quoted above your reply). */
  const reply = (message: ThreadMessage) =>
    thread &&
    router.push({
      pathname: inExplore ? "/explore/reply/[id]" : "/reply/[id]",
      params: {
        id: thread.storyId,
        commentId: thread.comment.id,
        replyToId: message.id,
      },
    });

  /** Who's on the other side, for the empty state and the "who can reply" note. */
  const otherName = thread
    ? userId === thread.storyAuthorId
      ? thread.comment.authorUsername
      : thread.storyAuthorUsername
    : "";

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      <ScreenHeader
        title="Conversation"
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
      />

      <View style={{ flex: 1 }}>
        <Breadcrumbs />

        {thread ? (
          <View style={{ flex: 1 }}>
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(m) => m.id}
              contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.md, gap: spacing.md }}
              // Keep the newest reply in view as replies load or get sent (not
              // when a message changes size, e.g. opening its transcript).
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
                    {userId === thread.storyAuthorId ? "On your story" : `On @${thread.storyAuthorUsername}'s story`}
                  </Text>
                  <Text style={typography.body}>{thread.storyQuestion}</Text>
                </View>
              }
              renderItem={({ item, index }) => {
                const quoted = item.replyToId ? indexOf.get(item.replyToId) : undefined;
                return (
                  <Message
                    message={item}
                    mine={item.authorId === userId}
                    isComment={index === 0}
                    quote={quoted === undefined ? undefined : messages[quoted]}
                    quoteIsMine={quoted !== undefined && messages[quoted].authorId === userId}
                    onQuotePress={
                      quoted === undefined
                        ? undefined
                        : () => listRef.current?.scrollToIndex({ index: quoted, viewPosition: 0.3 })
                    }
                    onReply={thread.canReply ? () => reply(item) : undefined}
                    onTranscriptFixed={
                      item.authorId === userId ? (transcript) => showFixedTranscript(item.id, transcript) : undefined
                    }
                  />
                );
              }}
              ListFooterComponent={
                thread.replies.length === 0 && thread.canReply ? (
                  <Text style={[typography.caption, { textAlign: "center" }]}>
                    {userId === thread.comment.authorId && userId !== thread.storyAuthorId
                      ? `@${otherName} can write back here too.`
                      : `Tap Reply under the comment to write back to @${otherName}. Only the two of you can reply here.`}
                  </Text>
                ) : undefined
              }
            />

            {/* Replying is from Reply under each message; say so for anyone else who opens this. */}
            {!thread.canReply && (
              <Text style={[typography.caption, { textAlign: "center", padding: spacing.md }]}>
                Only the storyteller and @{thread.comment.authorUsername} can reply here.
              </Text>
            )}
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
            {error || thread === null ? (
              <Text style={[typography.body, { textAlign: "center" }]}>
                {error ?? "This comment isn't here anymore."}
              </Text>
            ) : (
              <ActivityIndicator color={colors.daffodil} />
            )}
          </View>
        )}
      </View>
    </View>
  );
}

/** One message: who and when above a bubble. Yours on the right, theirs on the left. */
function Message({
  message,
  mine,
  isComment,
  quote,
  quoteIsMine,
  onQuotePress,
  onReply,
  onTranscriptFixed,
}: {
  message: ThreadMessage;
  mine: boolean;
  isComment: boolean;
  /** The message this one answers, shown as a quote at the top of the bubble. */
  quote?: ThreadMessage;
  quoteIsMine: boolean;
  /** Jumps to the quoted message. */
  onQuotePress?: () => void;
  /** Reply to this message. Missing if you can't reply in this conversation. */
  onReply?: () => void;
  /** Your own voice message: called after you fix its transcript. Missing for others' messages. */
  onTranscriptFixed?: (transcript: string) => void;
}) {
  const textColor = mine ? colors.plum : colors.white;
  const who = mine ? "You" : `@${message.authorUsername}`;
  return (
    <View style={{ alignItems: mine ? "flex-end" : "flex-start", gap: spacing.xxs }}>
      <Text style={typography.caption}>
        {mine ? "You" : `@${message.authorUsername}`}
        {isComment ? (message.kind === "voice" ? " left a voice comment" : " commented") : ""} ·{" "}
        {shortDate(message.createdAt)}
      </Text>
      <View
        style={{
          maxWidth: "85%",
          // A voice player needs room for its progress line.
          width: message.kind === "voice" ? "85%" : undefined,
          backgroundColor: mine ? MY_BUBBLE : THEIR_BUBBLE,
          borderRadius: radius.md,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          gap: spacing.xs,
        }}
      >
        {quote && (
          <Pressable
            onPress={onQuotePress}
            accessibilityRole="button"
            accessibilityLabel={`In reply to ${quoteIsMine ? "your message" : `@${quote.authorUsername}`}: ${messagePreview(quote)}`}
            accessibilityHint="Shows that message"
            style={({ pressed }) => ({
              borderLeftWidth: 3,
              borderLeftColor: textColor,
              paddingLeft: spacing.xs,
              opacity: pressed ? 0.5 : 0.75,
            })}
          >
            <Text style={[typography.caption, { color: textColor }]} numberOfLines={2}>
              <Text style={{ fontFamily: fonts.medium }}>{quoteIsMine ? "You" : `@${quote.authorUsername}`}</Text>
              {"  "}
              {messagePreview(quote)}
            </Text>
          </Pressable>
        )}
        {message.kind === "text" ? (
          <Text style={[typography.bodySmall, { color: textColor }]}>{message.body}</Text>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {message.audioUrl ? (
              <VoiceMessage
                url={message.audioUrl}
                savedDuration={message.durationSeconds}
                color={textColor}
                // Plum on your blush bubble, so the button doesn't disappear into it.
                buttonColor={mine ? colors.plum : colors.blush}
              />
            ) : (
              <Text style={[typography.caption, { color: textColor }]}>This recording isn't available right now.</Text>
            )}
            <VoiceTranscript message={message} color={textColor} onFixed={onTranscriptFixed} />
          </View>
        )}
      </View>
      {onReply && (
        <Pressable
          onPress={onReply}
          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Reply to ${mine ? "your message" : `${who}'s message`}`}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.xxs,
            paddingHorizontal: spacing.xxs,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <ReplyIcon size={iconSize.sm - 4} color={typography.caption.color} />
          <Text style={typography.caption}>Reply</Text>
        </Pressable>
      )}
    </View>
  );
}

/** A short version of a message for quotes: its text, its transcript, or "Voice message". */
function messagePreview(message: ThreadMessage) {
  if (message.kind === "text") return message.body ?? "";
  if (message.transcriptStatus === "ready" && message.transcript) return `🎙 ${message.transcript}`;
  return "🎙 Voice message";
}

/**
 * Transcript under a voice message: tap to show what was said, tap again to
 * hide it. On your own (`onFixed`), Edit fixes it once transcription is done.
 */
function VoiceTranscript({
  message,
  color,
  onFixed,
}: {
  message: ThreadMessage;
  color: string;
  onFixed?: (transcript: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const status = message.transcriptStatus ?? "pending";
  const canEdit = !!onFixed && status !== "pending";
  const text =
    status === "ready" && message.transcript
      ? message.transcript
      : status === "failed"
        ? "A transcript isn't available for this message."
        : "Transcript coming soon.";

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((v) => !v);
  };

  return (
    <View style={{ gap: spacing.xxs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Pressable
          onPress={toggle}
          hitSlop={{ top: 10, bottom: 10 }}
          accessibilityRole="button"
          accessibilityLabel={open ? "Hide transcript" : "Show transcript"}
          accessibilityState={{ expanded: open }}
          style={({ pressed }) => ({
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.xxs,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <TranscriptIcon size={iconSize.sm - 4} color={color} />
          <Text style={[typography.caption, { color, fontFamily: fonts.medium }]}>
            {open ? "Hide transcript" : "Transcript"}
          </Text>
        </Pressable>
        {canEdit && (
          <Pressable
            onPress={() => setEditing(true)}
            hitSlop={{ top: 10, bottom: 10 }}
            accessibilityRole="button"
            accessibilityLabel={message.transcript ? "Edit transcript" : "Write transcript"}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.xxs,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <WriteIcon size={iconSize.sm - 4} color={color} />
            <Text style={[typography.caption, { color, fontFamily: fonts.medium }]}>
              {message.transcript ? "Edit" : "Write one"}
            </Text>
          </Pressable>
        )}
      </View>
      {canEdit && (
        <TranscriptEditor
          visible={editing}
          transcript={message.transcript}
          onClose={() => setEditing(false)}
          onSave={async (text) => {
            const saved = await updateCommentTranscript(message.id, text);
            onFixed?.(saved);
            setOpen(true);
          }}
        />
      )}
      {open && (
        <Text
          style={[
            status === "ready" && message.transcript ? typography.bodySmall : typography.caption,
            { color, opacity: status === "ready" && message.transcript ? 1 : 0.8 },
          ]}
        >
          {text}
        </Text>
      )}
    </View>
  );
}

/** Play / pause and a progress line for a voice comment. */
function VoiceMessage({
  url,
  savedDuration,
  color,
  buttonColor,
}: {
  url: string;
  savedDuration: number | null;
  color: string;
  buttonColor: string;
}) {
  const player = useAudioPlayer({ uri: url }, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);
  // Stop when you leave the page.
  useFocusEffect(useCallback(() => () => player.pause(), [player]));
  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      player.seekTo(0);
    }
  }, [status.didJustFinish, player]);

  // Until the file loads, show the length saved with the comment.
  const duration = status.duration > 0 ? status.duration : (savedDuration ?? 0);
  const shown = scrubSeconds ?? status.currentTime;

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <Pressable
        onPress={() => (status.playing ? player.pause() : player.play())}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? "Pause voice comment" : "Play voice comment"}
        hitSlop={2}
        style={({ pressed }) => ({
          width: PLAY_SIZE,
          height: PLAY_SIZE,
          borderRadius: PLAY_SIZE / 2,
          backgroundColor: buttonColor,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed ? 0.8 : 1,
        })}
      >
        {status.playing ? (
          <PauseIcon size={iconSize.sm} color={colors.white} fill={colors.white} />
        ) : (
          <PlayIcon size={iconSize.sm} color={colors.white} fill={colors.white} style={{ marginLeft: 2 }} />
        )}
      </Pressable>
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <ScrubBar
          current={status.currentTime}
          duration={duration}
          onSeek={(seconds) => player.seekTo(seconds)}
          onScrubChange={setScrubSeconds}
          accessibilityLabel="Voice comment"
          step={5}
        />
        <Text
          style={[typography.caption, { color, fontVariant: ["tabular-nums"] }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {formatTime(shown)} / {formatTime(duration)}
        </Text>
      </View>
    </View>
  );
}
