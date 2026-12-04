/**
 * One message in a story's comments thread (src/screens/StoryCommentsScreen.tsx):
 * who and when above a bubble, yours on the right in Blush, others' on the
 * left. Written messages show their text; voice ones get a player and a
 * Transcript toggle (Edit on your own, src/components/TranscriptEditor.tsx).
 * A message that quotes another shows the quote at the top of its bubble.
 */
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { LayoutAnimation, Pressable, Text, View } from "react-native";

import { PauseIcon, PlayIcon, ReplyIcon, TranscriptIcon, TrashIcon, WriteIcon } from "./icons";
import { ScrubBar } from "./ScrubBar";
import { TranscriptEditor } from "./TranscriptEditor";
import { colors } from "../constants/colors";
import { iconSize, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import { updateCommentTranscript } from "../data/comments";
import type { ThreadMessage } from "../data/threads";
import { shortDate } from "../lib/dates";

/** Messages from others: the card color. Yours: blush. */
const THEIR_BUBBLE = colors.card;
const MY_BUBBLE = colors.blush;
const PLAY_SIZE = 40;

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** One message: who and when above a bubble. Yours on the right, theirs on the left. */
export function Message({
  message,
  mine,
  isComment,
  quote,
  quoteIsMine,
  onQuotePress,
  onReply,
  onDelete,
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
  /** Your own message: delete it (the screen asks to confirm first). Missing for others' messages. */
  onDelete?: () => void;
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
      {/* Actions under the bubble: Reply, and Delete on your own messages. */}
      <View style={{ flexDirection: "row", gap: spacing.md }}>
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
      {onDelete && (
        <Pressable
          onPress={onDelete}
          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Delete your message"
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.xxs,
            paddingHorizontal: spacing.xxs,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <TrashIcon size={iconSize.sm - 4} color={typography.caption.color} />
          <Text style={typography.caption}>Delete</Text>
        </Pressable>
      )}
      </View>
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
