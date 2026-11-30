import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Animated,
  Pressable,
  ScrollView,
  Text,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { IconButton } from "./IconButton";
import { CloseIcon, CollapseIcon, ExpandIcon, type LucideIcon } from "./icons";
import { colors } from "../constants/colors";
import { radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import type { TranscriptSegment, TranscriptStatus } from "../data/stories";

const TRACK = "rgba(255, 255, 255, 0.25)";
/**
 * Header icon sizes, chosen so the close X and the expand arrows look the same
 * size (about 16pt each, a bit smaller than the title so they don't compete
 * with it): Lucide's X fills half its box, the arrows three quarters. Both use
 * the same line thickness and a slightly dimmed white.
 */
const CLOSE_ICON_SIZE = 32;
const EXPAND_ICON_SIZE = 21;
const HEADER_STROKE = 2;
const HEADER_ICON_COLOR = "rgba(255, 255, 255, 0.8)";
const SCROLLBAR_WIDTH = 4;
const SCROLLBAR_MIN_THUMB = 32;
/** Space inside a panel: between the title row and its content, and below the content. */
const TEXT_PADDING_TOP = spacing.sm;
const TEXT_PADDING_BOTTOM = spacing.lg;
/**
 * Space around the transcript text. It sits straight on the page (no box), so
 * there's no side padding beyond the page's own, except room for the scroll
 * bar on the right.
 */
const TRANSCRIPT_PADDING = {
  paddingLeft: 0,
  paddingRight: spacing.md,
  paddingTop: spacing.md,
  paddingBottom: spacing.md,
};
/** Where the line being said sits, as a fraction of the box's height from the top. */
const ACTIVE_LINE_POSITION = 0.3;
/** After you scroll by hand, wait this long before following the audio again. */
const MANUAL_SCROLL_PAUSE_MS = 4000;
/** Highlight a line this many seconds early, so it lights up as it starts rather than just after. */
const HIGHLIGHT_LEAD_SECONDS = 0.15;
const DIM_LINE_OPACITY = 0.45;

type TranscriptTextProps = {
  transcript: string | null;
  status: TranscriptStatus;
  /** Timed phrases. With these the transcript shows one phrase per line; without, as plain text. */
  segments?: TranscriptSegment[] | null;
  /**
   * Where the recording is, in seconds. With segments, the line being said is
   * highlighted and kept in view, like song lyrics. Leave out when the story
   * isn't playing on this page (e.g. the reply page): the lines show unhighlighted.
   */
  currentTime?: number;
  /** Tapping a line calls this with its start time. Leave out to make lines not tappable. */
  onSeek?: (seconds: number) => void;
  /** Shown when status is "failed". Defaults to saying this story has none. */
  failedText?: string;
};

/**
 * A story's transcript, straight on the page with no box around it. It fills
 * its parent, and goes where the star and photos are when Transcript is on
 * (on the story page and the reply page).
 *
 * Stories transcribed with timings show one spoken phrase per line, with the
 * line being said highlighted as the story plays. Older ones show plain text.
 */
export function TranscriptText({ transcript, status, segments, currentTime, onSeek, failedText }: TranscriptTextProps) {
  const ready = status === "ready" && !!transcript;

  if (ready && segments && segments.length > 0) {
    return <TimedLines segments={segments} currentTime={currentTime} onSeek={onSeek} />;
  }
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg }}>
        <Text style={[typography.body, { textAlign: "center", opacity: 0.8 }]}>
          {status === "failed" ? (failedText ?? "A transcript isn't available for this story.") : "Transcript coming soon."}
        </Text>
      </View>
    );
  }
  return (
    <ScrollArea>
      <Text style={[typography.body, { fontSize: 18, lineHeight: 30 }]}>{transcript}</Text>
    </ScrollArea>
  );
}

/** The line being said at `time`: the last one that has started. -1 before the first. */
function activeLineAt(segments: TranscriptSegment[], time: number) {
  let active = -1;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].start <= time + HIGHLIGHT_LEAD_SECONDS) active = i;
    else break;
  }
  return active;
}

type TimedLinesProps = {
  segments: TranscriptSegment[];
  currentTime?: number;
  onSeek?: (seconds: number) => void;
};

/**
 * The transcript as lyrics: one phrase per line. While the story plays, the
 * line being said is full white and the rest are dimmed, and the box scrolls
 * to keep it a third of the way down. Scrolling by hand pauses that for a few
 * seconds. Tapping a line jumps the story there.
 */
function TimedLines({ segments, currentTime, onSeek }: TimedLinesProps) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  /** Each line's top, inside the scroll content. */
  const lineTops = useRef<number[]>([]);
  const lastManualScroll = useRef(0);
  const [viewHeight, setViewHeight] = useState(0);

  const synced = currentTime !== undefined;
  const active = synced ? activeLineAt(segments, currentTime) : -1;

  useEffect(() => {
    if (active < 0 || viewHeight === 0) return;
    if (Date.now() - lastManualScroll.current < MANUAL_SCROLL_PAUSE_MS) return;
    const top = lineTops.current[active];
    if (top === undefined) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, top - viewHeight * ACTIVE_LINE_POSITION), animated: true });
  }, [active, viewHeight]);

  return (
    <ScrollArea
      scrollRef={scrollRef}
      onViewHeight={setViewHeight}
      onScrollBeginDrag={() => (lastManualScroll.current = Date.now())}
      // Room under the last line, so it can scroll up to the highlight position too.
      extraBottomPadding={synced ? viewHeight * (1 - ACTIVE_LINE_POSITION) - TRANSCRIPT_PADDING.paddingBottom : 0}
    >
      <View style={{ gap: spacing.md }}>
        {segments.map((segment, i) => {
          const isActive = i === active;
          const line = (
            <Text
              style={{
                fontFamily: synced ? fonts.semiBold : fonts.regular,
                fontSize: synced ? 20 : 18,
                lineHeight: 28,
                letterSpacing: typography.body.letterSpacing,
                color: colors.white,
                opacity: !synced || isActive ? 1 : DIM_LINE_OPACITY,
              }}
            >
              {segment.text}
            </Text>
          );
          return (
            <View key={`${segment.start}-${i}`} onLayout={(e) => (lineTops.current[i] = e.nativeEvent.layout.y)}>
              {onSeek ? (
                <Pressable
                  onPress={() => onSeek(segment.start)}
                  accessibilityRole="button"
                  accessibilityLabel={segment.text}
                  accessibilityHint="Plays the story from this line"
                  accessibilityState={{ selected: isActive }}
                  style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                >
                  {line}
                </Pressable>
              ) : (
                line
              )}
            </View>
          );
        })}
      </View>
    </ScrollArea>
  );
}

/** Space around a panel's content (e.g. the Notes box on the reply page). */
export const PANEL_CONTENT_PADDING = {
  paddingLeft: spacing.md,
  paddingRight: spacing.lg,
  paddingTop: TEXT_PADDING_TOP,
  paddingBottom: TEXT_PADDING_BOTTOM,
};

type PanelBoxProps = {
  title: string;
  onClose: () => void;
  /** Replaces the X on the left, e.g. a check mark to confirm. */
  closeIcon?: LucideIcon;
  /** For screen readers; defaults to "Close <title>". */
  closeLabel?: string;
  /** Hides the close button (keeping its space), e.g. when the box has its own Done button. */
  hideClose?: boolean;
  expanded?: boolean;
  onToggleExpanded?: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * A rounded box with close on the left, title in the middle, and an optional
 * expand button on the right. Used for Notes on the reply page.
 */
export function PanelBox({
  title,
  onClose,
  closeIcon = CloseIcon,
  closeLabel,
  hideClose,
  expanded,
  onToggleExpanded,
  style,
  children,
}: PanelBoxProps) {
  const name = title.toLowerCase();
  return (
    <View
      style={[
        {
          backgroundColor: colors.plum,
          borderColor: colors.dusk,
          borderWidth: 1,
          borderRadius: radius.md * 2,
          paddingHorizontal: spacing.sm,
          paddingTop: spacing.xs,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {hideClose ? (
          // Keeps the title centered.
          <View style={{ width: 44 }} />
        ) : (
          <IconButton
            icon={closeIcon}
            label={closeLabel ?? `Close ${name}`}
            onPress={onClose}
            size={CLOSE_ICON_SIZE}
            strokeWidth={HEADER_STROKE}
            color={HEADER_ICON_COLOR}
          />
        )}
        <Text style={[typography.title, { flex: 1, textAlign: "center" }]} accessibilityRole="header">
          {title}
        </Text>
        {onToggleExpanded ? (
          <IconButton
            icon={expanded ? CollapseIcon : ExpandIcon}
            label={expanded ? `Make ${name} smaller` : `Make ${name} bigger`}
            onPress={onToggleExpanded}
            size={EXPAND_ICON_SIZE}
            strokeWidth={HEADER_STROKE}
            color={HEADER_ICON_COLOR}
          />
        ) : (
          // Keeps the title centered.
          <View style={{ width: 44 }} />
        )}
      </View>
      {children}
    </View>
  );
}

type ScrollAreaProps = {
  children: ReactNode;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  onViewHeight?: (height: number) => void;
  onScrollBeginDrag?: () => void;
  /** Added under the content, e.g. so the last lyric line can scroll up. */
  extraBottomPadding?: number;
};

/**
 * Scrollable transcript with a scroll bar that's always visible on the
 * right, so it's obvious there's more to read. The system scroll bar only
 * appears while scrolling on iOS, so this draws its own. It only shows when
 * the content is longer than the box.
 */
function ScrollArea({ children, scrollRef, onViewHeight, onScrollBeginDrag, extraBottomPadding = 0 }: ScrollAreaProps) {
  const [viewHeight, setViewHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const scrollY = useRef(new Animated.Value(0)).current;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        onLayout={(e) => {
          setViewHeight(e.nativeEvent.layout.height);
          onViewHeight?.(e.nativeEvent.layout.height);
        }}
        onScrollBeginDrag={onScrollBeginDrag}
        onContentSizeChange={(_, h) => setContentHeight(h)}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
        scrollEventThrottle={16}
        // Extra room on the right so the text never runs under the scroll bar.
        contentContainerStyle={[
          TRANSCRIPT_PADDING,
          { paddingBottom: TRANSCRIPT_PADDING.paddingBottom + Math.max(0, extraBottomPadding) },
        ]}
      >
        {children}
      </ScrollView>

      <ScrollIndicator
        viewHeight={viewHeight}
        contentHeight={contentHeight}
        scrollY={scrollY}
        top={TRANSCRIPT_PADDING.paddingTop}
        bottom={TRANSCRIPT_PADDING.paddingBottom}
      />
    </View>
  );
}

type ScrollIndicatorProps = {
  /** Height of the visible, scrolling area. */
  viewHeight: number;
  /** Full height of what's inside it. */
  contentHeight: number;
  /** How far it's scrolled, kept up to date by the scrolling view. */
  scrollY: Animated.Value;
  /** Space above and below the track, so it lines up with the text. */
  top: number;
  bottom: number;
  right?: number;
};

/**
 * The always-visible scroll bar on the right of the transcript and Notes, so
 * it's obvious there's more to read. The system scroll bar only appears while
 * scrolling on iOS, so this draws its own. Place it inside a View that wraps
 * the scrolling view; it only shows when the content is longer than the view.
 */
export function ScrollIndicator({ viewHeight, contentHeight, scrollY, top, bottom, right = 0 }: ScrollIndicatorProps) {
  const scrollable = viewHeight > 0 && contentHeight > viewHeight + 1;
  if (!scrollable) return null;

  // The track lines up with the text, and stops short of the bottom so the
  // box's rounded corner doesn't clip it.
  const trackHeight = Math.max(0, viewHeight - top - bottom);
  const thumbHeight = Math.min(trackHeight, Math.max(SCROLLBAR_MIN_THUMB, (trackHeight * viewHeight) / contentHeight));
  const maxScroll = Math.max(1, contentHeight - viewHeight);
  const thumbTravel = Math.max(0, trackHeight - thumbHeight);

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: "absolute",
        top,
        bottom,
        right,
        width: SCROLLBAR_WIDTH,
        borderRadius: SCROLLBAR_WIDTH / 2,
        backgroundColor: TRACK,
      }}
    >
      <Animated.View
        style={{
          height: thumbHeight,
          borderRadius: SCROLLBAR_WIDTH / 2,
          backgroundColor: colors.white,
          transform: [
            {
              translateY: scrollY.interpolate({
                inputRange: [0, maxScroll],
                outputRange: [0, thumbTravel],
                extrapolate: "clamp",
              }),
            },
          ],
        }}
      />
    </View>
  );
}
