/**
 * Breadcrumbs: the trail of pages you've opened in this tab, directly under
 * the top bar on the sky background, e.g. "Home › Notifications ›
 * Conversation". The last one is the page you're on; tap an earlier one to go
 * straight back to it.
 *
 * Put <Breadcrumbs /> first inside the page's content, under its
 * ScreenHeader, so it sits on the sky (the page's <SkyBackground />, which
 * fills the whole screen, top bar included). It renders nothing on the
 * first page of a tab, so tab home pages can leave it out.
 *
 * Each page's name is the title its ScreenHeader shows (or its `crumb`, when
 * the title alone would be unclear, e.g. "Comments" for one story's
 * Notifications page): ScreenHeader calls useBreadcrumbTitle. Pages whose
 * header hasn't shown yet fall back to ROUTE_LABELS.
 *
 * `disabled` (e.g. while a reply or story is unsaved) shows the trail but
 * makes the earlier pages untappable, so the only way out is the page's own
 * Back button, which asks before throwing away the draft.
 *
 * Needs BreadcrumbProvider around the app (src/app/_layout.tsx).
 */
import { useNavigation, useRoute, useRouter } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";

import { colors } from "../constants/colors";
import { spacing } from "../constants/spacing";
import { fonts, typography } from "../constants/typography";

/** Names for pages whose header hasn't given one yet, by route name. */
const ROUTE_LABELS: Record<string, string> = {
  index: "Home",
  activity: "Notifications",
  saved: "Saved Stories",
  "story/[id]": "Story",
  "reply/[id]": "Reply",
  "comments/[id]": "Comments",
  "thread/[id]": "Conversation",
  "galaxy/[id]": "Galaxy",
  record: "Your story",
};

/** Small, so the tappable area is padded out with hitSlop instead. */
const CRUMB_HIT_SLOP = { top: 12, bottom: 12, left: 4, right: 4 };

type Titles = {
  titles: Record<string, string>;
  setTitle: (routeKey: string, title: string | null) => void;
};

const TitlesContext = createContext<Titles | null>(null);

/** Remembers each open page's name, so the pages after it can show it in their trail. */
export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [titles, setTitles] = useState<Record<string, string>>({});
  const setTitle = useCallback((routeKey: string, title: string | null) => {
    setTitles((current) => {
      if (title === null) {
        if (!(routeKey in current)) return current;
        const next = { ...current };
        delete next[routeKey];
        return next;
      }
      return current[routeKey] === title ? current : { ...current, [routeKey]: title };
    });
  }, []);
  const value = useMemo(() => ({ titles, setTitle }), [titles, setTitle]);
  return <TitlesContext.Provider value={value}>{children}</TitlesContext.Provider>;
}

type StackState = { index: number; routes: { key: string; name: string }[] };

/** Names this page in the breadcrumbs (`title`; empty while it's loading). Called by ScreenHeader. */
export function useBreadcrumbTitle(title: string) {
  const setTitle = useContext(TitlesContext)?.setTitle;
  const route = useRoute();
  useEffect(() => {
    setTitle?.(route.key, title || null);
  }, [setTitle, route.key, title]);
  useEffect(() => () => setTitle?.(route.key, null), [setTitle, route.key]);
}

/** The trail up to this page. Renders nothing on the first page of a tab. */
export function Breadcrumbs({ disabled = false }: { disabled?: boolean }) {
  const context = useContext(TitlesContext);
  const route = useRoute();
  const navigation = useNavigation();
  const router = useRouter();
  const scrollRef = useRef<ScrollViewInstance>(null);

  // The pages in this tab's stack, kept up to date as pages open and close.
  const [stack, setStack] = useState<StackState | undefined>(() => navigation.getState() as StackState | undefined);
  useEffect(() => {
    const update = () => setStack(navigation.getState() as StackState | undefined);
    const unsubscribers = [navigation.addListener("focus", update), navigation.addListener("state", update)];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [navigation]);

  if (!stack?.routes) return null;
  // Up to this page (pages opened after it aren't part of its trail).
  const here = stack.routes.findIndex((r) => r.key === route.key);
  if (here < 1) return null;
  const trail = stack.routes.slice(0, here + 1).map((r, i) => ({
    key: r.key,
    label: context?.titles[r.key] || ROUTE_LABELS[r.name] || "Back",
    stepsBack: here - i,
  }));

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      // Long trails: keep the page you're on in view.
      onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
      // Reserve the full caption line and padding above the screen's scrollable content.
      style={{ flexGrow: 0, flexShrink: 0, minHeight: typography.caption.lineHeight + spacing.xs * 2 }}
      contentContainerStyle={{ alignItems: "center", paddingHorizontal: spacing.md, paddingVertical: spacing.xs }}
      accessibilityRole="toolbar"
      accessibilityLabel="Where you are"
    >
      {trail.map((crumb, i) => {
        const current = crumb.stepsBack === 0;
        return (
          <View key={crumb.key} style={{ flexDirection: "row", alignItems: "center" }}>
            {i > 0 && (
              <Text
                style={[typography.caption, { marginHorizontal: spacing.xs }]}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                ›
              </Text>
            )}
            {current ? (
              <Text
                style={[typography.caption, { color: colors.daffodil, fontFamily: fonts.medium }]}
                numberOfLines={1}
                accessibilityLabel={`${crumb.label}, current page`}
              >
                {crumb.label}
              </Text>
            ) : disabled ? (
              <Text style={[typography.caption, { opacity: 0.5 }]} numberOfLines={1}>
                {crumb.label}
              </Text>
            ) : (
              <Pressable
                onPress={() => router.dismiss(crumb.stepsBack)}
                hitSlop={CRUMB_HIT_SLOP}
                accessibilityRole="button"
                accessibilityLabel={`Back to ${crumb.label}`}
              >
                {/* No underline: the yellow current page and the › separators already set these apart. */}
                {({ pressed }) => (
                  <Text style={[typography.caption, { opacity: pressed ? 0.6 : 1 }]} numberOfLines={1}>
                    {crumb.label}
                  </Text>
                )}
              </Pressable>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}
