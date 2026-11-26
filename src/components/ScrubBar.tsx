import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, View } from "react-native";

import { colors } from "../constants/colors";

const TRACK = "rgba(255, 255, 255, 0.25)";
const TRACK_HEIGHT = 4;
const THUMB_SIZE = 14;
/** The thumb grows a little while you drag it. */
const THUMB_DRAG_SCALE = 1.4;
/** Extra touch area above and below, so the thin line is easy to grab. */
const HIT_SLOP = { top: 12, bottom: 12 };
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

  // The pan handlers are made once, so they read the latest values from here.
  const latest = useRef({ width, duration, disabled, onSeek });
  latest.current = { width, duration, disabled, onSeek };
  const startX = useRef(0);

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

  const pan = useMemo(() => {
    const secondsAt = (x: number) => {
      const { width: w, duration: d } = latest.current;
      return Math.max(0, Math.min(1, x / w)) * d;
    };
    const canScrub = () => !latest.current.disabled && latest.current.width > 0 && latest.current.duration > 0;
    const finish = (x: number) => {
      const seconds = secondsAt(x);
      setDragging(false);
      setScrub(seconds);
      if (settle.current) clearTimeout(settle.current.timer);
      settle.current = {
        target: seconds,
        timer: setTimeout(() => {
          settle.current = null;
          setScrub(null);
        }, SETTLE_MS),
      };
      latest.current.onSeek(seconds);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: canScrub,
      onMoveShouldSetPanResponder: canScrub,
      // Don't let a scrolling list take the drag away.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        // The line and thumb ignore touches, so this is always from the bar's left edge.
        startX.current = e.nativeEvent.locationX;
        setDragging(true);
        setScrub(secondsAt(startX.current));
      },
      onPanResponderMove: (_, g) => setScrub(secondsAt(startX.current + g.dx)),
      onPanResponderRelease: (_, g) => finish(startX.current + g.dx),
      onPanResponderTerminate: (_, g) => finish(startX.current + g.dx),
    });
  }, []);

  const shown = scrub ?? current;
  const progress = duration > 0 ? Math.max(0, Math.min(1, shown / duration)) : 0;

  const seekBy = (seconds: number) => onSeek(Math.max(0, Math.min(duration, current + seconds)));

  return (
    <View
      {...pan.panHandlers}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      hitSlop={HIT_SLOP}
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
  );
}
