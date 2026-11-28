import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";

import { colors } from "../constants/colors";

const TRACK = "rgba(255, 255, 255, 0.25)";
const TRACK_HEIGHT = 4;
const THUMB_SIZE = 14;
/** The thumb grows a little while you drag it. */
const THUMB_DRAG_SCALE = 1.4;
/** Extra touch area above and below, so the thin line is easy to grab. */
const HIT_SLOP = { top: 12, bottom: 12 };
/**
 * A drag starts scrubbing after moving this far sideways. Kept tiny so the bar
 * claims the drag long before iOS's swipe-back gesture can (see below).
 */
const ACTIVE_OFFSET_X = 2;
/** Moving this far up or down first lets the screen scroll instead. */
const FAIL_OFFSET_Y = 10;
/** A touch that moves less than this is a tap: jump to that spot. */
const TAP_SLOP = 6;
/** After letting go, keep showing where you dropped it until playback catches up (or this long). */
const SETTLE_MS = 1000;

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

type Props = {
  /** Where playback is now, in seconds. */
  current: number;
  duration: number;
  /** Jump to this many seconds. Called when you tap or let go after dragging. */
  onSeek: (seconds: number) => void;
  /**
   * The position you're dragging to (seconds), or null when not dragging.
   * Use it to show the time under your finger instead of the playback time.
   */
  onScrubChange?: (seconds: number | null) => void;
  /** No dragging or tapping, e.g. before the recording is loaded. */
  disabled?: boolean;
  /** For screen readers, e.g. "Story progress". */
  accessibilityLabel: string;
  /** How far screen-reader swipe up / down moves, in seconds. */
  step?: number;
};

/**
 * The progress line under a Play button. Tap anywhere on it to jump there,
 * or drag along it to scrub: the line and times follow your finger, and the
 * audio jumps there when you let go.
 */
export function ScrubBar({ current, duration, onSeek, onScrubChange, disabled, accessibilityLabel, step = 10 }: Props) {
  const [width, setWidth] = useState(0);
  /** Where your finger is (seconds) while dragging, or where you let go until playback catches up. */
  const [scrub, setScrub] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const settle = useRef<{ target: number; timer: ReturnType<typeof setTimeout> } | null>(null);

  const onScrubChangeRef = useRef(onScrubChange);
  onScrubChangeRef.current = onScrubChange;
  useEffect(() => onScrubChangeRef.current?.(scrub), [scrub]);

  // Once playback reaches where you let go, go back to following it.
  useEffect(() => {
    if (settle.current && Math.abs(current - settle.current.target) < 0.75) {
      clearTimeout(settle.current.timer);
      settle.current = null;
      setScrub(null);
    }
  }, [current]);
  useEffect(
    () => () => {
      if (settle.current) clearTimeout(settle.current.timer);
    },
    [],
  );

  const secondsAt = (x: number) => (width > 0 ? Math.max(0, Math.min(1, x / width)) * duration : 0);

  const seekTo = (seconds: number) => {
    setScrub(seconds);
    if (settle.current) clearTimeout(settle.current.timer);
    settle.current = {
      target: seconds,
      timer: setTimeout(() => {
        settle.current = null;
        setScrub(null);
      }, SETTLE_MS),
    };
    onSeek(seconds);
  };

  const canScrub = !disabled && width > 0 && duration > 0;
  /** The current touch. A ref, not state, so gesture callbacks always see the latest value. */
  const touch = useRef({ startX: 0, startY: 0, dragging: false });

  /**
   * Why a native gesture (react-native-gesture-handler) instead of PanResponder:
   * on iOS you can swipe right anywhere on a screen to go back. That gesture is
   * decided natively, so a JS touch handler is too slow to stop it on a quick
   * flick. This pan gesture is also native: it activates after just
   * ACTIVE_OFFSET_X points of sideways movement, and once it's active iOS
   * cancels the swipe-back for that touch. Swiping anywhere else on the
   * screen still goes back as usual.
   */
  const pan = usePanGesture({
    enabled: canScrub,
    runOnJS: true, // callbacks update React state, so run them on the JS thread
    disableReanimated: true,
    hitSlop: HIT_SLOP,
    activeOffsetX: [-ACTIVE_OFFSET_X, ACTIVE_OFFSET_X],
    failOffsetY: [-FAIL_OFFSET_Y, FAIL_OFFSET_Y],
    onBegin: (e) => {
      // Finger down: remember where, in case this turns out to be a tap.
      touch.current = { startX: e.x, startY: e.y, dragging: false };
    },
    onActivate: (e) => {
      touch.current.dragging = true;
      setDragging(true);
      setScrub(secondsAt(e.x));
    },
    onUpdate: (e) => setScrub(secondsAt(e.x)),
    onFinalize: (e) => {
      const { startX, startY, dragging: wasDragging } = touch.current;
      touch.current.dragging = false;
      setDragging(false);
      const isTap = Math.abs(e.x - startX) < TAP_SLOP && Math.abs(e.y - startY) < TAP_SLOP;
      // After a drag, jump to where you let go. After a tap, jump to the tapped spot.
      // (If you scrolled the page up or down instead, do nothing.)
      if (wasDragging || isTap) seekTo(secondsAt(e.x));
    },
  });

  const shown = scrub ?? current;
  const progress = duration > 0 ? Math.max(0, Math.min(1, shown / duration)) : 0;

  const seekBy = (seconds: number) => onSeek(Math.max(0, Math.min(duration, current + seconds)));

  return (
    <GestureDetector gesture={pan}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: `${formatTime(shown)} of ${formatTime(duration)}` }}
        accessibilityState={{ disabled: !!disabled }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => !disabled && seekBy(e.nativeEvent.actionName === "increment" ? step : -step)}
        style={{ height: THUMB_SIZE, justifyContent: "center" }}
      >
        <View pointerEvents="none" style={{ height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2, backgroundColor: TRACK }}>
          <View
            style={{
              width: `${progress * 100}%`,
              height: TRACK_HEIGHT,
              borderRadius: TRACK_HEIGHT / 2,
              backgroundColor: colors.white,
            }}
          />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: progress * width - THUMB_SIZE / 2,
            width: THUMB_SIZE,
            height: THUMB_SIZE,
            borderRadius: THUMB_SIZE / 2,
            backgroundColor: colors.white,
            opacity: disabled ? 0.5 : 1,
            transform: [{ scale: dragging ? THUMB_DRAG_SCALE : 1 }],
          }}
        />
      </View>
    </GestureDetector>
  );
}
