/**
 * The app's pop-ups, in place of the system alert and action sheet, so every
 * one looks the same: a Dusk card on a dimmed sky, a title, an optional
 * message, and full-width pill buttons. The main button is Blush with white
 * text; the safe choice ("Cancel", "Keep editing") is an outlined pill.
 *
 * Anywhere in the app (DialogProvider is in src/app/_layout.tsx):
 *
 *   const dialog = useDialog();
 *   if (await dialog.confirm({ title: "Discard your story?", confirmLabel: "Discard" })) leave();
 *   await dialog.notify("Story shared", "It's a new star in your sky.");
 *   const i = await dialog.choose({ title: "Replay tour", options: ["Part 1", "Part 2"] }); // index or null
 *
 * Inside another Modal (e.g. a sheet), a pop-up has to be rendered inside
 * that Modal to show on top of it, so use useLocalDialog() there and render
 * its `element` inside the sheet.
 *
 * Every answer comes once the pop-up has fully faded out, so it's safe to
 * navigate away (or open another pop-up) right after.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Modal, Platform, Pressable, Text, View } from "react-native";

import { PrimaryButton } from "./PrimaryButton";
import { colors } from "../constants/colors";
import { minTouchTarget, radius, spacing } from "../constants/spacing";
import { typography } from "../constants/typography";

/** A little longer than the Modal's fade out. */
const DISMISS_FALLBACK_MS = 500;

// ---------------------------------------------------------------------------
// The card
// ---------------------------------------------------------------------------

export type DialogButton = {
  label: string;
  onPress: () => void;
  /** "primary": Blush. "quiet": outlined, for the safe choice. */
  kind?: "primary" | "quiet";
};

type DialogProps = {
  visible: boolean;
  title: string;
  message?: string;
  /** Top to bottom. */
  buttons: DialogButton[];
  /** Back gesture (Android). */
  onRequestClose: () => void;
  /** Called once it has fully closed (iOS waits for the fade; Android right away). */
  onDismiss?: () => void;
};

export function Dialog({ visible, title, message, buttons, onRequestClose, onDismiss }: DialogProps) {
  // Screen readers hear it as soon as it opens, like an alert.
  useEffect(() => {
    if (visible) AccessibilityInfo.announceForAccessibility(message ? `${title}. ${message}` : title);
  }, [visible, title, message]);

  // Android has no onDismiss on Modal, so call it as soon as it's hidden.
  const wasVisible = useRef(visible);
  useEffect(() => {
    if (Platform.OS !== "ios" && wasVisible.current && !visible) onDismiss?.();
    wasVisible.current = visible;
  }, [visible, onDismiss]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onRequestClose}
      onDismiss={Platform.OS === "ios" ? onDismiss : undefined}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(12, 6, 12, 0.66)",
          alignItems: "center",
          justifyContent: "center",
          padding: spacing.lg,
        }}
      >
        <View
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={{
            alignSelf: "stretch",
            maxWidth: 400,
            backgroundColor: colors.dusk,
            borderRadius: radius.md,
            padding: spacing.lg,
            gap: spacing.sm,
          }}
        >
          <Text style={[typography.title, { textAlign: "center" }]} accessibilityRole="header">
            {title}
          </Text>
          {message ? <Text style={[typography.bodySmall, { textAlign: "center" }]}>{message}</Text> : null}
          <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
            {buttons.map((b, i) =>
              b.kind === "quiet" ? (
                <QuietButton key={i} {...b} />
              ) : (
                <PrimaryButton key={i} label={b.label} color={colors.blush} textColor={colors.white} onPress={b.onPress} />
              ),
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Full-width outlined pill with white text, for the safe choice. */
function QuietButton({ label, onPress }: DialogButton) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        minHeight: minTouchTarget + 4,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.4)",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.lg,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={[typography.button, { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Asking
// ---------------------------------------------------------------------------

type Question = {
  title: string;
  message?: string;
  /** Answered with the tapped button's index. */
  buttons: { label: string; kind?: "primary" | "quiet" }[];
  /** What Back (Android) answers: the cancel button's index, or null. */
  cancelIndex: number | null;
};

export type ConfirmOptions = {
  title: string;
  message?: string;
  /** e.g. "Discard", "Delete" or "Share". */
  confirmLabel: string;
  /** Defaults to "Cancel". */
  cancelLabel?: string;
};

export type ChooseOptions = {
  title: string;
  message?: string;
  /** One Blush button each. A "Cancel" goes under them. */
  options: string[];
};

export type Dialogs = {
  /** Yes (true) or no (false). */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** A message with one OK button. */
  notify: (title: string, message?: string, okLabel?: string) => Promise<void>;
  /** One of several options: its index, or null for Cancel. */
  choose: (options: ChooseOptions) => Promise<number | null>;
};

/** Pop-ups rendered by the caller: put `element` on screen (e.g. inside a sheet's Modal). */
export function useLocalDialog(): Dialogs & { element: ReactNode } {
  const [question, setQuestion] = useState<Question | null>(null);
  const [visible, setVisible] = useState(false);
  const resolver = useRef<((answer: number | null) => void) | null>(null);
  const answer = useRef<number | null>(null);
  /** Asked while another is still open or fading out: shown after it. */
  const queue = useRef<{ q: Question; resolve: (answer: number | null) => void }[]>([]);

  const show = useCallback((q: Question, resolve: (answer: number | null) => void) => {
    answer.current = q.cancelIndex;
    resolver.current = resolve;
    setQuestion(q);
    setVisible(true);
  }, []);

  const ask = useCallback(
    (q: Question) =>
      new Promise<number | null>((resolve) => {
        if (resolver.current) queue.current.push({ q, resolve });
        else show(q, resolve);
      }),
    [show],
  );

  const onDismiss = useCallback(() => {
    const resolve = resolver.current;
    if (!resolve) return;
    resolver.current = null;
    resolve(answer.current);
    const next = queue.current.shift();
    if (next) show(next.q, next.resolve);
  }, [show]);

  const close = (index: number | null) => {
    answer.current = index;
    setVisible(false);
    // In case the closed event never comes, answer anyway after the fade,
    // but only this question (not one shown in the meantime).
    const asked = resolver.current;
    setTimeout(() => {
      if (resolver.current === asked) onDismiss();
    }, DISMISS_FALLBACK_MS);
  };

  // Never leave a question hanging if the screen goes away.
  useEffect(
    () => () => {
      resolver.current?.(null);
      for (const { resolve } of queue.current) resolve(null);
    },
    [],
  );

  const dialogs = useMemo<Dialogs>(
    () => ({
      confirm: async ({ title, message, confirmLabel, cancelLabel = "Cancel" }) =>
        (await ask({
          title,
          message,
          buttons: [{ label: confirmLabel }, { label: cancelLabel, kind: "quiet" }],
          cancelIndex: 1,
        })) === 0,
      notify: async (title, message, okLabel = "OK") => {
        await ask({ title, message, buttons: [{ label: okLabel }], cancelIndex: 0 });
      },
      choose: async ({ title, message, options }) => {
        const i = await ask({
          title,
          message,
          buttons: [...options.map((label) => ({ label })), { label: "Cancel", kind: "quiet" as const }],
          cancelIndex: options.length,
        });
        return i !== null && i < options.length ? i : null;
      },
    }),
    [ask],
  );

  const element = question ? (
    <Dialog
      visible={visible}
      title={question.title}
      message={question.message}
      buttons={question.buttons.map((b, i) => ({ ...b, onPress: () => close(i) }))}
      onRequestClose={() => close(question.cancelIndex)}
      onDismiss={onDismiss}
    />
  ) : null;

  return { ...dialogs, element };
}

// ---------------------------------------------------------------------------
// App-wide
// ---------------------------------------------------------------------------

const DialogContext = createContext<Dialogs | null>(null);

/** Renders the app's pop-ups above every screen. Goes in the root layout. */
export function DialogProvider({ children }: { children: ReactNode }) {
  const { element, confirm, notify, choose } = useLocalDialog();
  const value = useMemo(() => ({ confirm, notify, choose }), [confirm, notify, choose]);
  return (
    <DialogContext.Provider value={value}>
      {children}
      {element}
    </DialogContext.Provider>
  );
}

export function useDialog(): Dialogs {
  const value = useContext(DialogContext);
  if (!value) throw new Error("useDialog must be used inside <DialogProvider>.");
  return value;
}
