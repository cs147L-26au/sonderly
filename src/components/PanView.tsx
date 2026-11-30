import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, PanResponder, View, type LayoutChangeEvent } from "react-native";

import { useReduceMotion } from "../lib/useReduceMotion";

type Props = {
  /** Size of the whole canvas in points. Can be bigger than the screen in both directions. */
  contentWidth: number;
  contentHeight: number;
  children: ReactNode;
  /**
   * A point on the canvas to bring to the middle of the screen (as close as
   * the edges allow), e.g. a search match. Glides there each time it changes.
   */
  focus?: { x: number; y: number } | null;
};

// Tuned to feel close to an iOS scroll view.
const FRICTION = 0.95; // share of fling speed kept each frame (60fps)
const MIN_SPEED = 0.02; // points per ms; below this the fling stops
const SPRING = 0.15; // how hard an edge pulls back each frame
const RUBBER = 0.45; // how far you can drag past an edge (0 = not at all)
const DRAG_START = 6; // points moved before a touch counts as a drag, not a tap
const FOCUS_MS = 450; // how long gliding to a `focus` point takes

/**
 * A canvas you can drag in any direction, with momentum when you let go and
 * a soft bounce at the edges. Starts centered. Taps still reach children
 * (e.g. Pressables) unless the finger moves.
 *
 * Built on React Native's PanResponder, so it needs no extra packages.
 */
export function PanView({ contentWidth, contentHeight, children, focus }: Props) {
  const reduceMotion = useReduceMotion();
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const offset = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  // Plain refs so the gesture handlers always see current values.
  const pos = useRef({ x: 0, y: 0 });
  const dragStart = useRef({ x: 0, y: 0 });
  const frame = useRef<number | null>(null);
  const bounds = useRef({ minX: 0, maxX: 0, minY: 0, maxY: 0 });

  // Offsets are negative: dragging the canvas left shows its right side.
  // If the canvas is smaller than the screen on an axis, it's centered there.
  bounds.current = {
    minX: Math.min(0, viewport.width - contentWidth),
    maxX: Math.max(0, (viewport.width - contentWidth) / 2),
    minY: Math.min(0, viewport.height - contentHeight),
    maxY: Math.max(0, (viewport.height - contentHeight) / 2),
  };
  if (bounds.current.maxX > 0) bounds.current.minX = bounds.current.maxX;
  if (bounds.current.maxY > 0) bounds.current.minY = bounds.current.maxY;

  const moveTo = (x: number, y: number) => {
    pos.current = { x, y };
    offset.setValue({ x, y });
  };

  const stopFling = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };

  // Center the canvas the first time we know the screen size.
  const centered = useRef(false);
  useEffect(() => {
    if (centered.current || viewport.width === 0) return;
    centered.current = true;
    const b = bounds.current;
    moveTo((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
  }, [viewport.width]);

  // If the canvas changes size (e.g. galaxies reload), ease back inside the edges.
  useEffect(() => {
    if (centered.current) fling(0, 0);
  }, [contentWidth, contentHeight]);

  useEffect(() => stopFling, []);

  // Glide to the focus point (ease out), or jump there with Reduce Motion.
  useEffect(() => {
    if (!focus || viewport.width === 0) return;
    stopFling();
    const b = bounds.current;
    const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
    const to = {
      x: clamp(viewport.width / 2 - focus.x, b.minX, b.maxX),
      y: clamp(viewport.height / 2 - focus.y, b.minY, b.maxY),
    };
    if (reduceMotion) {
      moveTo(to.x, to.y);
      return;
    }
    const from = { ...pos.current };
    const startedAt = Date.now();
    const step = () => {
      const t = Math.min(1, (Date.now() - startedAt) / FOCUS_MS);
      const e = 1 - Math.pow(1 - t, 3);
      moveTo(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
      frame.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    frame.current = requestAnimationFrame(step);
    // Only a new focus point (or screen size) starts a glide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, viewport.width, viewport.height]);

  /** Momentum after letting go, springing back if past an edge. */
  const fling = (vx: number, vy: number) => {
    stopFling();
    let last = Date.now();
    let speed = { x: vx, y: vy }; // points per ms

    const step = () => {
      const now = Date.now();
      const dt = Math.min(now - last, 32); // ms; capped so a stall doesn't teleport
      last = now;
      const b = bounds.current;
      let { x, y } = pos.current;
      let settled = true;

      [x, speed.x, settled] = axisStep(x, speed.x, b.minX, b.maxX, dt, settled);
      [y, speed.y, settled] = axisStep(y, speed.y, b.minY, b.maxY, dt, settled);

      moveTo(x, y);
      frame.current = settled ? null : requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        // A touch during a fling stops it (and doesn't count as a tap).
        onStartShouldSetPanResponderCapture: () => frame.current !== null,
        // Otherwise only take over once the finger moves, so taps reach children.
        onMoveShouldSetPanResponderCapture: (_, g) =>
          Math.abs(g.dx) > DRAG_START || Math.abs(g.dy) > DRAG_START,
        onPanResponderGrant: () => {
          stopFling();
          dragStart.current = { ...pos.current };
        },
        onPanResponderMove: (_, g) => {
          const b = bounds.current;
          moveTo(
            rubberBand(dragStart.current.x + g.dx, b.minX, b.maxX),
            rubberBand(dragStart.current.y + g.dy, b.minY, b.maxY),
          );
        },
        onPanResponderRelease: (_, g) => fling(g.vx, g.vy),
        onPanResponderTerminate: () => fling(0, 0),
        onPanResponderTerminationRequest: () => false,
      }),
    [], // handlers only read refs, so they never need to be recreated
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setViewport({ width, height });
  };

  return (
    <View style={{ flex: 1, overflow: "hidden" }} onLayout={onLayout} {...responder.panHandlers}>
      <Animated.View
        style={{
          width: contentWidth,
          height: contentHeight,
          transform: [{ translateX: offset.x }, { translateY: offset.y }],
        }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

/** While dragging past an edge, move less the further you go. */
function rubberBand(value: number, min: number, max: number) {
  if (value > max) return max + (value - max) * RUBBER;
  if (value < min) return min - (min - value) * RUBBER;
  return value;
}

/** One frame of fling physics on one axis. Returns [position, speed, settled]. */
function axisStep(
  p: number,
  v: number,
  min: number,
  max: number,
  dt: number,
  settled: boolean,
): [number, number, boolean] {
  const frames = dt / 16.67;
  const over = p > max ? p - max : p < min ? p - min : 0;

  if (over !== 0) {
    // Past an edge: kill outward speed fast and spring back.
    v *= Math.pow(0.6, frames);
    p += v * dt - over * (1 - Math.pow(1 - SPRING, frames));
    if (Math.abs(over) < 0.5 && Math.abs(v) < MIN_SPEED) return [over > 0 ? max : min, 0, settled];
    return [p, v, false];
  }

  if (Math.abs(v) < MIN_SPEED) return [p, 0, settled];
  p += v * dt;
  v *= Math.pow(FRICTION, frames);
  return [p, v, false];
}
