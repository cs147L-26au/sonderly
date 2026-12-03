/**
 * The onboarding tour: a guided walk through the real app, shown once per
 * account (profiles.onboarded_at) right after someone first lands on Your
 * Stories.
 *
 * How it works:
 * - The screen dims except for one spotlighted spot (a pink ring), with a
 *   pink tip next to it.
 * - "Info" steps explain something; tap Next. The spot can't be tapped, so
 *   reading a tip never opens a screen by accident.
 * - "Tap" steps ask you to press the real button in the spot (it pulses).
 *   Touches go straight through the hole to the app, and the tour moves on
 *   when you get where it's pointing (a new screen) or tap the spot.
 * - Every tip has Skip tour. Finishing or skipping saves onboarded_at.
 *
 * Pieces:
 * - <TourProvider> (in src/app/(tabs)/_layout.tsx) holds the state and draws
 *   <TourOverlay /> above the whole tab area.
 * - <TourTarget id="..."> wraps anything the tour points at. It reports where
 *   it is on screen. If a step's target isn't on screen yet (e.g. during a
 *   screen transition), the tip waits for it.
 *
 * Accessibility: each tip is announced to screen readers when it appears,
 * all buttons have labels and 44pt touch targets, and the pulse is turned
 * off when Reduce Motion is on.
 *
 * Two tours, both in this file (BASICS and RECORDING below; reorder or
 * reword steps there):
 * - "basics" (Part 1): shown once after sign up. Your sky, notifications,
 *   saved, then Explore, a galaxy, a story. It ends by offering Part 2.
 * - "recording" (Part 2): sharing your first story for real. Pick a topic,
 *   record, pause, finish, add photos, share, then see your new star.
 *   Optional: "Not now" at the end of Part 1, and it can be started any
 *   time with useTour().startTour("recording") from a button the team adds.
 * - "replies" (Part 3): follows Part 2. @sonderly leaves a first comment on
 *   the new story (supabase/migrations/..._welcome_reply.sql), then the tour
 *   shows the bell, the comment, and how to reply, and ends with a
 *   congratulations card.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { usePathname } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type HostInstance,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { colors } from "../constants/colors";
import { minTouchTarget, radius, spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";
import { requestWelcomeReply } from "../data/comments";
import { getMyProfile, markOnboarded } from "../data/profiles";
import { useUserId } from "./auth";

/** Key for the on-phone backup of "this person has seen the tour". */
const doneKey = (userId: string) => `sonderly.tourDone.${userId}`;

/**
 * Saves that someone has seen the tour: on their profile (so it holds on
 * any phone), plus on this phone as a backup if the network save fails.
 */
function saveDone(userId: string) {
  AsyncStorage.setItem(doneKey(userId), "1").catch(() => {});
  markOnboarded(userId).catch((e: Error) => console.warn(e.message));
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

/** Where people can start the tour again (see the bottom of Your Stories). */
export const REPLAY_HINT = "You can replay this tour anytime: tap Replay tour at the bottom of Your Stories.";

/** The three tours: the basics (Part 1), sharing your first story (Part 2), and replies (Part 3). */
export type TourName = "basics" | "recording" | "replies";

/** What a tip button does. */
type TourAction =
  | "next"
  /** Ends the tour (and saves onboarded_at). */
  | "finish"
  /** Jumps ahead to the step with this id, e.g. skipping the photo steps. */
  | { goTo: string }
  /** Switches to another tour, from its first step. */
  | { start: TourName }
  /** Asks @sonderly for a first comment on your story, then moves on. */
  | "welcomeReply";

type TourStep = {
  id: string;
  /**
   * "card": a centered card over a dimmed screen, no spotlight.
   * "info": spotlight + tip with a button (Next by default).
   * "tap": spotlight you press yourself; moves on by itself.
   */
  kind: "card" | "info" | "tap";
  /** The TourTarget to spotlight (info and tap steps). */
  target?: string;
  title: string | ((username: string) => string);
  body: string;
  /** Main button (cards and info steps). Defaults to "Next". */
  primary?: { label: string; action: TourAction };
  /** An extra, quieter button, e.g. "Not now" or "Skip photos". */
  secondary?: { label: string; action: TourAction };
  /** Tap steps: move on once the screen's address matches this. */
  arriveAt?: (path: string) => boolean;
  /**
   * Tap steps: move on when this TourTarget is tapped. Defaults to the
   * spotlighted target. Steps with arriveAt ignore taps.
   */
  advanceOnTapOf?: string;
};

const BASICS: TourStep[] = [
  {
    id: "welcome",
    kind: "card",
    title: (u) => `Welcome, @${u}`,
    body: "Want a quick look around? The tour has 3 short parts, and you can skip anytime.",
    primary: { label: "Start tour", action: "next" },
  },
  {
    id: "sky",
    kind: "info",
    target: "home-sky",
    title: "This is your sky",
    body: "Every story you share becomes a star here.",
  },
  {
    id: "bell",
    kind: "info",
    target: "home-bell",
    title: "Replies to your stories",
    body: "When someone comments or asks a question, it shows up here.",
  },
  {
    id: "saved",
    kind: "info",
    target: "home-saved",
    title: "Saved stories",
    body: "Stories you bookmark are kept here for later.",
  },
  {
    id: "explore-tab",
    kind: "tap",
    target: "tab-explore",
    title: "Tap Explore",
    body: "Wander into other people's stories.",
    arriveAt: (p) => p.startsWith("/explore"),
  },
  {
    id: "galaxy",
    kind: "tap",
    target: "explore-sky",
    title: "Each galaxy is a person",
    body: "Their stories live inside. Tap any galaxy to visit it. You can drag to look around.",
    arriveAt: (p) => p.includes("/galaxy/"),
  },
  {
    id: "star",
    kind: "tap",
    target: "galaxy-sky",
    title: "Each star is a story",
    body: "Tap a star to open it.",
    arriveAt: (p) => p.includes("/story/"),
  },
  {
    id: "play",
    kind: "tap",
    target: "story-play",
    title: "Tap Play to listen",
    body: "Hear their story in their own voice.",
  },
  {
    id: "actions",
    kind: "info",
    target: "story-actions",
    title: "Reply, read along, or save it",
    body: "See what others said and reply, read the transcript, or bookmark the story for later.",
  },
  {
    id: "share-tab",
    kind: "tap",
    target: "tab-share",
    title: "This is where you share",
    body: "Tap Add to see how sharing a story works.",
    secondary: { label: "Maybe later", action: "finish" },
    arriveAt: (p) => p.startsWith("/share"),
  },
  {
    id: "part-2",
    kind: "card",
    title: "Share your first story",
    body: "Want us to walk you through recording, adding photos and sharing? You can also do this later.",
    primary: { label: "Show me how", action: { start: "recording" } },
    secondary: { label: "Not now", action: { goTo: "basics-done" } },
  },
  {
    id: "basics-done",
    kind: "card",
    title: "Congratulations, you're all set!",
    body: `You know your way around Sonderly. Whenever you're ready, tap Add to share your first story. ${REPLAY_HINT}`,
    primary: { label: "Start exploring", action: "finish" },
  },
];

const RECORDING: TourStep[] = [
  {
    id: "topic",
    kind: "tap",
    target: "share-topics",
    title: "Pick a topic",
    body: "Choose what you'd like to talk about.",
  },
  {
    id: "prompt",
    kind: "info",
    target: "share-prompt",
    title: "This is your prompt",
    body: "Answer it in your own words. Tap the arrow for a different one, or write your own.",
  },
  {
    id: "continue",
    kind: "tap",
    target: "share-continue",
    title: "Tap Continue",
    body: "Next, you'll record your story.",
    arriveAt: (p) => p.endsWith("/record"),
  },
  {
    id: "heads-up",
    kind: "info",
    target: "record-main",
    title: "Next, you'll record your voice",
    body: "Recording starts as soon as you tap this pink button. Nothing is shared until you finish and confirm.",
    primary: { label: "I'm ready", action: "next" },
  },
  {
    id: "record",
    kind: "tap",
    target: "record-main",
    title: "Tap to start recording",
    body: "The first time, your phone asks to use the microphone. Recording begins right after.",
  },
  {
    id: "recording",
    kind: "info",
    target: "record-main",
    title: "You're recording",
    body: "Take your time. Tap this button to pause, and again to keep going.",
    primary: { label: "Got it", action: "next" },
  },
  {
    id: "finish",
    kind: "tap",
    target: "record-finish",
    title: "Tap the square when you're done",
    body: "You can listen back before you share.",
  },
  {
    id: "photos",
    kind: "tap",
    target: "record-photos",
    title: "Add photos (optional)",
    body: "Tap Photos to add up to 3. They'll circle your star.",
    secondary: { label: "Skip photos", action: { goTo: "share" } },
  },
  {
    id: "photos-box",
    kind: "tap",
    target: "record-photos-box",
    advanceOnTapOf: "record-photos-done",
    title: "Pick your photos",
    body: "Tap the dashed square to choose photos, then tap Done.",
    secondary: { label: "Skip photos", action: { goTo: "share" } },
  },
  {
    id: "share",
    kind: "tap",
    target: "record-send",
    title: "Tap the check mark to share",
    body: "You'll see a summary and confirm first. This posts your story for everyone to hear.",
    arriveAt: (p) => p === "/",
  },
  {
    id: "first-star",
    kind: "info",
    target: "home-sky",
    title: "There's your first star",
    body: "Tap it anytime to listen back or see who replied.",
    primary: { label: "Next", action: { start: "replies" } },
  },
];

const REPLIES: TourStep[] = [
  {
    id: "part-3",
    kind: "card",
    title: "Someone wants to hear more",
    body: "When people listen to your story, they can ask questions. Let's see what a reply looks like. @sonderly will leave the first one.",
    primary: { label: "Show me", action: "welcomeReply" },
    secondary: { label: "Not now", action: { goTo: "congrats" } },
  },
  {
    id: "bell",
    kind: "tap",
    target: "home-bell",
    title: "You have a new comment",
    body: "The red dot on the bell means something new. Tap the bell.",
    arriveAt: (p) => p.endsWith("/activity"),
  },
  {
    id: "open-comment",
    kind: "tap",
    target: "notifications-list",
    title: "Tap @sonderly's comment",
    body: "Tap it to read what they said.",
  },
  {
    id: "reply-back",
    kind: "info",
    target: "notifications-list",
    title: "Write back anytime",
    body: "Tap Open comments to see everyone's comments on your story. Reply to this story at the bottom answers by voice or in writing.",
  },
  {
    id: "congrats",
    kind: "card",
    title: "Congratulations, you're all set!",
    body: `You've heard a story, shared your own, and seen how replies work. Welcome to Sonderly. We can't wait to hear more from you. ${REPLAY_HINT}`,
    primary: { label: "Start exploring", action: "finish" },
  },
];

const TOURS: Record<TourName, TourStep[]> = { basics: BASICS, recording: RECORDING, replies: REPLIES };

/** Steps that count toward "2 of 8" in each tour (cards don't). */
const counted = (tour: TourName) => TOURS[tour].filter((s) => s.kind !== "card");

/** Shown above every tip, so people know how far along they are. */
const PART_LABEL: Record<TourName, string> = {
  basics: "Part 1 of 3",
  recording: "Part 2 of 3",
  replies: "Part 3 of 3",
};


// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

type Rect = { x: number; y: number; width: number; height: number };
type Registered = { measure: (cb: (rect: Rect) => void) => void };

type TourContextValue = {
  /**
   * Shows a tour from its start, e.g. a future "Replay tour" or "How to
   * share a story" button: startTour("basics") or startTour("recording").
   */
  startTour: (tour: TourName) => void;
  register: (id: string, target: Registered) => () => void;
  /** Goes up when the tour adds data (the @sonderly comment), so screens can reload. */
  dataVersion: number;
  /** Whether a tour is running (a tip may be on screen). */
  touring: boolean;
  /** Called by a TourTarget when it's tapped. */
  notifyTap: (id: string) => void;
};

const TourContext = createContext<TourContextValue | null>(null);

/**
 * A number that changes when the tour adds something (like @sonderly's
 * comment). Add it to a screen's reload dependencies so it refreshes while
 * open. Always 0 outside the tour.
 */
export function useTourDataVersion() {
  return useContext(TourContext)?.dataVersion ?? 0;
}

/**
 * Whether a tour is running, so a screen can hold back its own pop-ups
 * (like the recording messages) instead of crowding the tips. Always false
 * outside the tour.
 */
export function useTouring() {
  return useContext(TourContext)?.touring ?? false;
}

export function useTour() {
  const value = useContext(TourContext);
  if (!value) throw new Error("useTour must be used inside <TourProvider>.");
  return value;
}

type Position = { tour: TourName; index: number };

export function TourProvider({ children }: { children: ReactNode }) {
  const userId = useUserId();
  const pathname = usePathname();
  /** Which tour and step is showing, or null for none. */
  const [position, setPosition] = useState<Position | null>(null);
  const [username, setUsername] = useState("");
  const targets = useRef(new Map<string, Registered>());

  // Show the basics once: when the profile says it hasn't been seen.
  useEffect(() => {
    let cancelled = false;
    getMyProfile(userId)
      .then((p) => {
        if (cancelled || !p) return;
        setUsername(p.username);
        // Only a real "not seen yet" (null) starts it. If the column is
        // missing (migration not run), don't show it every launch.
        if (p.onboarded_at !== null) return;
        // Backup on this phone, in case saving to the profile failed last time.
        return AsyncStorage.getItem(doneKey(userId))
          .catch(() => null)
          .then((doneHere) => {
            if (cancelled) return;
            if (doneHere) {
              // Finished here before but the profile wasn't updated: try again.
              markOnboarded(userId).catch((e: Error) => console.warn(e.message));
              return;
            }
            setPosition({ tour: "basics", index: 0 });
          });
      })
      .catch((e: Error) => console.warn(e.message)); // no tour is better than a broken one
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const step = position ? TOURS[position.tour][position.index] : null;

  // Any way out of a tour (finishing, skipping, "Not now") marks the
  // onboarding as seen. Doing it again later is harmless.
  const finish = useCallback(() => {
    setPosition(null);
    saveDone(userId);
  }, [userId]);

  const [dataVersion, setDataVersion] = useState(0);

  const run = useCallback(
    (action: TourAction) => {
      if (action === "finish") return finish();
      if (action === "welcomeReply") {
        // Post @sonderly's comment, then show the bell. If that can't happen
        // (no @sonderly account yet, or it failed), skip to the end.
        requestWelcomeReply()
          .then((id) => {
            setDataVersion((v) => v + 1);
            setPosition((pos) => {
              if (!pos) return null;
              const steps = TOURS[pos.tour];
              const index = id ? pos.index + 1 : steps.findIndex((s) => s.id === "congrats");
              return index >= 0 ? { tour: pos.tour, index } : null;
            });
          })
          .catch((e: Error) => {
            console.warn(e.message);
            setPosition((pos) => pos && { tour: pos.tour, index: TOURS[pos.tour].findIndex((s) => s.id === "congrats") });
          });
        return;
      }
      if (typeof action === "object" && "start" in action) {
        saveDone(userId);
        return setPosition({ tour: action.start, index: 0 });
      }
      setPosition((pos) => {
        if (!pos) return null;
        const steps = TOURS[pos.tour];
        const index = action === "next" ? pos.index + 1 : steps.findIndex((s) => s.id === action.goTo);
        if (index < 0 || index >= steps.length) {
          saveDone(userId);
          return null;
        }
        return { tour: pos.tour, index };
      });
    },
    [finish, userId],
  );

  // Tap steps that lead to another screen move on once you get there. Only a
  // change of screen counts, so being there already doesn't skip the step.
  const pathAtStart = useRef(pathname);
  useEffect(() => {
    pathAtStart.current = pathname;
    // Only reset when the step changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  useEffect(() => {
    if (step?.kind === "tap" && step.arriveAt && pathname !== pathAtStart.current && step.arriveAt(pathname)) {
      run("next");
    }
  }, [pathname, step, run]);

  // Finds where the current step's target is. Stable per step, so the
  // overlay's measuring timer isn't restarted on every render.
  const measureTarget = useCallback(
    (cb: (rect: Rect | null) => void) => {
      const t = step?.target ? targets.current.get(step.target) : undefined;
      if (t) t.measure(cb);
      else cb(null);
    },
    [step],
  );

  const value = useMemo<TourContextValue>(
    () => ({
      startTour: (tour) => setPosition({ tour, index: 0 }),
      dataVersion,
      touring: step !== null,
      register: (id, target) => {
        targets.current.set(id, target);
        return () => {
          if (targets.current.get(id) === target) targets.current.delete(id);
        };
      },
      notifyTap: (id) => {
        // Tap steps without a screen to arrive at move on when their spot is tapped.
        if (step?.kind === "tap" && !step.arriveAt && (step.advanceOnTapOf ?? step.target) === id) run("next");
      },
    }),
    [step, run, dataVersion],
  );

  const steps = position ? counted(position.tour) : [];
  const countIndex = step ? steps.findIndex((s) => s.id === step.id) : -1;

  return (
    <TourContext.Provider value={value}>
      <View style={{ flex: 1 }}>
        {children}
        {step && position && (
          <TourOverlay
            key={`${position.tour}-${step.id}`}
            step={step}
            username={username}
            part={PART_LABEL[position.tour]}
            counter={countIndex >= 0 ? `${countIndex + 1} of ${steps.length}` : null}
            measureTarget={measureTarget}
            onAction={run}
            onSkip={finish}
          />
        )}
      </View>
    </TourContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Targets
// ---------------------------------------------------------------------------

type TourTargetProps = {
  id: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * Marks something the tour can point at. Renders a plain View around its
 * children, so give it the layout style the children's wrapper would have
 * had (e.g. flex: 1). Outside a TourProvider it does nothing.
 */
export function TourTarget({ id, style, children }: TourTargetProps) {
  const tour = useContext(TourContext);
  const ref = useRef<HostInstance>(null);

  useEffect(() => {
    if (!tour) return;
    return tour.register(id, {
      measure: (cb) => ref.current?.measureInWindow((x, y, width, height) => cb({ x, y, width, height })),
    });
  }, [tour, id]);

  return (
    <View ref={ref} collapsable={false} style={style} onTouchEnd={() => tour?.notifyTap(id)}>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Overlay
// ---------------------------------------------------------------------------

const DIM = "rgba(12, 6, 12, 0.66)";
/** Space between the target and the spotlight ring. */
const RING_PAD = 6;
/** The ring never gets closer than this to the screen's edges. */
const SCREEN_INSET = 4;
const TIP_MAX_WIDTH = 300;
const EDGE = spacing.md;
/** How long to wait for a step's target before showing its tip anyway. */
const WAIT_FOR_TARGET_MS = 1500;

type OverlayProps = {
  step: TourStep;
  username: string;
  /** e.g. "Part 1 of 3". */
  part: string;
  /** e.g. "2 of 8", or null for cards. */
  counter: string | null;
  measureTarget: (cb: (rect: Rect | null) => void) => void;
  onAction: (action: TourAction) => void;
  onSkip: () => void;
};

function TourOverlay({ step, username, part, counter, measureTarget, onAction, onSkip }: OverlayProps) {
  const window = useWindowDimensions();
  const rootRef = useRef<HostInstance>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  /** The target still isn't on screen after a moment (e.g. the screen failed to load). */
  const [waitedLong, setWaitedLong] = useState(false);
  const pulse = useRef(new Animated.Value(0)).current;

  const title = typeof step.title === "function" ? step.title(username) : step.title;

  // Keep the spotlight on its target: screens slide in, and things move.
  useEffect(() => {
    if (step.kind === "card") return;
    const update = () =>
      measureTarget((target) => {
        if (!target || target.width === 0) return setRect(null);
        // Positions are relative to the whole window; convert to this overlay.
        rootRef.current?.measureInWindow((ox, oy) =>
          setRect((old) => {
            const r = { x: target.x - ox, y: target.y - oy, width: target.width, height: target.height };
            const same =
              old &&
              Math.abs(old.x - r.x) < 1 &&
              Math.abs(old.y - r.y) < 1 &&
              Math.abs(old.width - r.width) < 1 &&
              Math.abs(old.height - r.height) < 1;
            return same ? old : r;
          }),
        );
      });
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [step, measureTarget]);

  useEffect(() => {
    const timer = setTimeout(() => setWaitedLong(true), WAIT_FOR_TARGET_MS);
    return () => clearTimeout(timer);
  }, []);

  // Read each tip aloud when it appears.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${part}. ${title}. ${step.body}`);
  }, [part, title, step.body]);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  // Tap steps pulse gently, unless Reduce Motion is on.
  useEffect(() => {
    if (step.kind !== "tap" || reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [step.kind, reduceMotion, pulse]);

  // Tap steps have no main button: you press the real thing instead.
  const primary = step.kind === "tap" ? undefined : (step.primary ?? { label: "Next", action: "next" as const });
  // The last step's Done already ends the tour, so it doesn't need Skip.
  const isLast = primary?.action === "finish";
  const tip = (
    <Tip
      part={part}
      title={title}
      body={step.body}
      counter={counter}
      primary={primary && { label: primary.label, onPress: () => onAction(primary.action) }}
      secondary={step.secondary && { label: step.secondary.label, onPress: () => onAction(step.secondary!.action) }}
      // Cards with their own "Not now" don't need Skip tour as well.
      onSkip={isLast || (step.kind === "card" && step.secondary) ? undefined : onSkip}
    />
  );

  // Cards, or a spotlight step whose target isn't on screen yet.
  if (step.kind === "card" || !rect) {
    return (
      <View ref={rootRef} style={[StyleSheet.absoluteFill, { backgroundColor: DIM, justifyContent: "center", padding: EDGE }]}>
        {/* A spotlight step waits quietly for its screen to slide in. If it
            never shows up, the tip appears in the middle so Skip is reachable. */}
        {step.kind === "card" || waitedLong ? (
          <View style={{ alignSelf: "center", width: "100%", maxWidth: TIP_MAX_WIDTH }}>{tip}</View>
        ) : null}
      </View>
    );
  }

  // The spot with a little room around it, but never past the screen's edges
  // (e.g. the Explore tab sits right at the bottom-right corner).
  const left = Math.max(SCREEN_INSET, rect.x - RING_PAD);
  const top = Math.max(SCREEN_INSET, rect.y - RING_PAD);
  const right = Math.min(window.width - SCREEN_INSET, rect.x + rect.width + RING_PAD);
  const bottom = Math.min(window.height - SCREEN_INSET, rect.y + rect.height + RING_PAD);
  const hole = { x: left, y: top, width: right - left, height: bottom - top };
  // A big spot (a whole screen area) gets its tip inside it.
  const huge = hole.height > window.height * 0.45;
  const ringRadius = Math.min(hole.width, hole.height) < 90 ? Math.min(hole.width, hole.height) / 2 : radius.md;

  // Tip above the spot if it's in the bottom half of the screen, else below.
  const below = hole.y + hole.height / 2 < window.height / 2;
  const tipWidth = Math.min(TIP_MAX_WIDTH, window.width - EDGE * 2);
  const centerX = hole.x + hole.width / 2;
  const tipLeft = Math.max(EDGE, Math.min(window.width - EDGE - tipWidth, centerX - tipWidth / 2));

  // Blocks touches on the dimmed parts (and on the spot itself in info steps).
  const block = { onStartShouldSetResponder: () => true };

  return (
    <View ref={rootRef} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Dim everything around the hole: above, below, left, right. */}
      <View {...block} style={{ position: "absolute", left: 0, right: 0, top: 0, height: Math.max(0, hole.y), backgroundColor: DIM }} />
      <View {...block} style={{ position: "absolute", left: 0, right: 0, top: hole.y + hole.height, bottom: 0, backgroundColor: DIM }} />
      <View {...block} style={{ position: "absolute", left: 0, width: Math.max(0, hole.x), top: hole.y, height: hole.height, backgroundColor: DIM }} />
      <View {...block} style={{ position: "absolute", left: hole.x + hole.width, right: 0, top: hole.y, height: hole.height, backgroundColor: DIM }} />
      {step.kind === "info" && (
        <View {...block} style={{ position: "absolute", left: hole.x, top: hole.y, width: hole.width, height: hole.height }} />
      )}

      {/* The pink ring around the spot */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: hole.x,
          top: hole.y,
          width: hole.width,
          height: hole.height,
          borderRadius: ringRadius,
          borderWidth: 2,
          borderColor: colors.blush,
          // A gentle flicker that stays the same size, so it never runs off screen.
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }),
        }}
      />

      <View
        style={{
          position: "absolute",
          left: tipLeft,
          width: tipWidth,
          // Big spots (a whole list or sky) get the tip along their bottom,
          // so the top of the list (e.g. the newest comment) stays tappable.
          ...(huge
            ? { bottom: window.height - (hole.y + hole.height) + spacing.lg }
            : below
              ? { top: hole.y + hole.height + spacing.sm }
              : { bottom: window.height - hole.y + spacing.sm }),
        }}
      >
        {tip}
      </View>
    </View>
  );
}

type TipButton = { label: string; onPress: () => void };

type TipProps = {
  /** e.g. "Part 1 of 3", shown small above the title. */
  part: string;
  title: string;
  body: string;
  /** e.g. "2 of 8". */
  counter: string | null;
  /** The filled main button; leave out for none (tap steps). */
  primary?: TipButton;
  /** A quieter text button next to it, e.g. "Not now" or "Skip photos". */
  secondary?: TipButton;
  /** Leave out to hide Skip tour. */
  onSkip?: () => void;
};

function Tip({ part, title, body, counter, primary, secondary, onSkip }: TipProps) {
  const textButton = (b: TipButton) => (
    <Pressable
      key={b.label}
      onPress={b.onPress}
      accessibilityRole="button"
      accessibilityLabel={b.label}
      style={{ minHeight: minTouchTarget, justifyContent: "center" }}
    >
      <Text style={[typography.button, { color: colors.plum }]}>{b.label}</Text>
    </Pressable>
  );

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ backgroundColor: colors.blush, borderRadius: radius.md * 1.4, padding: spacing.md, gap: spacing.xxs }}
    >
      <Text style={[typography.caption, { color: colors.plum, fontSize: 12, fontFamily: fonts.medium }]}>{part}</Text>
      <Text style={[typography.bodySmall, { fontFamily: fonts.semiBold, color: colors.plum }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[typography.caption, { color: colors.plum, opacity: 1 }]}>{body}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: spacing.xs, gap: spacing.md }}>
        {onSkip && textButton({ label: "Skip tour", onPress: onSkip })}
        {secondary && textButton(secondary)}
        <View style={{ flex: 1 }} />
        {counter && (
          <Text style={[typography.caption, { color: colors.plum, fontSize: 12 }]} accessibilityLabel={`Step ${counter}`}>
            {counter}
          </Text>
        )}
        {primary && (
          <Pressable
            onPress={primary.onPress}
            accessibilityRole="button"
            style={({ pressed }) => ({
              minHeight: minTouchTarget,
              justifyContent: "center",
              paddingHorizontal: spacing.md,
              borderRadius: radius.full,
              backgroundColor: colors.plum,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text style={[typography.button, { color: colors.white }]}>{primary.label}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
