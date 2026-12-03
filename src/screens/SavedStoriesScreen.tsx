/**
 * Saved Stories: stories you bookmarked, most recently saved first. Opened
 * from the bookmark on Your Stories. Saved stories are private: only you see
 * this list.
 *
 * Laid out like Notifications (src/screens/NotificationsScreen.tsx), with
 * rows in the same card style as src/components/CommentList.tsx. Based on the
 * "Saved Stories (Modified)" Figma frame: avatar, "@name's story", and the
 * prompt they answered.
 *
 * - Tap a row to open the story. Back returns here.
 * - The bookmark on the right of each row removes it from your saved stories.
 * - Topic chips and a search (the magnifier) narrow the list by topic, by
 *   the prompt's words, or by @username.
 * - Pull down to refresh. The list also reloads every time you open it, so a
 *   story you just saved or unsaved on its page is up to date.
 */
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, LayoutAnimation, Pressable, RefreshControl, Text, View } from "react-native";

import { IconButton } from "../components/IconButton";
import { BackIcon, CloseIcon, SaveIcon, SearchIcon, UserIcon } from "../components/icons";
import { ScreenHeader } from "../components/ScreenHeader";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { FilterChips, filterSummary, parseTopicsParam, SearchBar, searchKey } from "../components/FilterChips";
import { SkyBackground } from "../components/SkyBackground";
import { colors } from "../constants/colors";
import { iconSize, radius, spacing } from "../constants/spacing";
import { STORY_THEMES, themeLabel, type Theme } from "../constants/themes";
import { fonts, typography } from "../constants/typography";
import { getMySavedStories, setSaved, type SavedStory } from "../data/reactions";
import { useUserId } from "../lib/auth";
import { useDialog } from "../components/Dialog";

/** Same card color as an unread Notifications row. */
const ROW_BACKGROUND = "rgba(117, 80, 111, 0.85)";
const AVATAR_SIZE = 40;

export default function SavedStoriesScreen() {
  const dialog = useDialog();
  const router = useRouter();
  const userId = useUserId();
  // null = loading
  const [stories, setStories] = useState<SavedStory[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Starts with the topic filter that was on in Your Stories, if any.
  const { topics: topicsFromHome } = useLocalSearchParams<{ topics?: string }>();
  const [topics, setTopics] = useState<Set<Theme>>(() => parseTopicsParam(topicsFromHome));
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const c: Partial<Record<Theme, number>> = {};
    for (const t of STORY_THEMES) c[t.id] = 0;
    for (const s of stories ?? []) c[s.theme] = (c[s.theme] ?? 0) + 1;
    return c;
  }, [stories]);

  const shown = useMemo(() => {
    const q = searchKey(query);
    return (stories ?? []).filter(
      (s) =>
        (topics.size === 0 || topics.has(s.theme)) &&
        (!q || s.question.toLowerCase().includes(q) || s.authorUsername.toLowerCase().includes(q)),
    );
  }, [stories, topics, query]);
  const summary = filterSummary(topics, query, shown.length, stories?.length ?? 0, {
    one: "saved story",
    many: "saved stories",
  });
  const filtering = summary !== null;

  const load = useCallback(
    () =>
      getMySavedStories(userId)
        .then((s) => {
          setStories(s);
          setError(null);
        })
        .catch((e: Error) => setError(e.message)),
    [userId],
  );

  // Reload each time the page is opened.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const unsave = (story: SavedStory) => {
    // Take it off the list right away; put it back if that fails.
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setStories((list) => list && list.filter((s) => s.storyId !== story.storyId));
    setSaved(story.storyId, userId, false).catch((e: Error) => {
      dialog.notify("Couldn't remove this story", e.message);
      load();
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      <ScreenHeader
        title="Saved Stories"
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
        right={
          stories && stories.length > 0 ? (
            <IconButton
              icon={searching ? CloseIcon : SearchIcon}
              label={searching ? "Close search" : "Search saved stories"}
              onPress={() => {
                if (searching) setQuery("");
                setSearching(!searching);
              }}
            />
          ) : undefined
        }
      />

      <View style={{ flex: 1 }}>
        <Breadcrumbs />

        {stories && stories.length > 0 && (
          <>
            {searching && (
              <SearchBar value={query} onChangeText={setQuery} placeholder="Search prompts or @usernames" autoFocus />
            )}
            <FilterChips selected={topics} onChange={setTopics} counts={counts} />
            {summary && (
              <Text
                style={[typography.caption, { paddingHorizontal: spacing.md, color: colors.mutedText }]}
                accessibilityLiveRegion="polite"
              >
                {summary}
              </Text>
            )}
          </>
        )}

        {stories ? (
          <FlatList
            data={shown}
            keyboardShouldPersistTaps="handled"
            keyExtractor={(s) => s.storyId}
            contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.md, gap: spacing.sm }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  load().finally(() => setRefreshing(false));
                }}
                tintColor={colors.daffodil}
              />
            }
            ListEmptyComponent={
              <Text style={[typography.body, { textAlign: "center", opacity: 0.8, marginTop: spacing.xl }]}>
                {filtering
                  ? "No saved stories match. Try another topic or search."
                  : "Tap the bookmark on a story to save it. Your saved stories will show up here."}
              </Text>
            }
            renderItem={({ item }) => (
              <SavedRow
                story={item}
                onOpen={() => router.push({ pathname: "/story/[id]", params: { id: item.storyId } })}
                onUnsave={() => unsave(item)}
              />
            )}
          />
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
            {error ? (
              <Text style={[typography.body, { textAlign: "center" }]}>{error}</Text>
            ) : (
              <ActivityIndicator color={colors.daffodil} />
            )}
          </View>
        )}
      </View>
    </View>
  );
}

type SavedRowProps = {
  story: SavedStory;
  onOpen: () => void;
  onUnsave: () => void;
};

/** One saved story: avatar, "@name's story", the prompt, and a bookmark to remove it. */
function SavedRow({ story, onOpen, onUnsave }: SavedRowProps) {
  const title = `@${story.authorUsername}'s story`;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: ROW_BACKGROUND,
        borderRadius: radius.md,
        paddingRight: spacing.xxs,
      }}
    >
      {/* Most of the row opens the story */}
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${themeLabel(story.theme)}: ${story.question}`}
        accessibilityHint="Opens the story"
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          padding: spacing.sm,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View
          style={{
            width: AVATAR_SIZE,
            height: AVATAR_SIZE,
            borderRadius: AVATAR_SIZE / 2,
            backgroundColor: "rgba(255, 255, 255, 0.18)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UserIcon size={iconSize.sm + 2} color={colors.white} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[typography.bodySmall, { fontFamily: fonts.medium }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={typography.caption} numberOfLines={2}>
            {story.question}
          </Text>
        </View>
      </Pressable>

      {/* Filled bookmark, like a saved story's Save button. Tap to unsave. */}
      <IconButton
        icon={SaveIcon}
        label={`Remove ${title} from saved stories`}
        onPress={onUnsave}
        size={iconSize.md}
        color={colors.blush}
        fill={colors.blush}
      />
    </View>
  );
}
