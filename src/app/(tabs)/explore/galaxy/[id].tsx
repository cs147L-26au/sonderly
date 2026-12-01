import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { parseTopicsParam, SkyTopicFilter, useSkyTopics } from "../../../../components/FilterChips";
import { IconButton } from "../../../../components/IconButton";
import { BackIcon, ReportIcon } from "../../../../components/icons";
import { ReportModal } from "../../../../components/ReportModal";
import { ScreenHeader } from "../../../../components/ScreenHeader";
import { Breadcrumbs } from "../../../../components/Breadcrumbs";
import { SkyBackground } from "../../../../components/SkyBackground";
import { StorySky } from "../../../../components/StorySky";
import { colors } from "../../../../constants/colors";
import { iconSize, spacing } from "../../../../constants/spacing";
import { typography } from "../../../../constants/typography";
import { galaxyDisplayName, getGalaxy, type Galaxy } from "../../../../data/profiles";
import { useUserId } from "../../../../lib/auth";
import { TourTarget } from "../../../../lib/tour";

/**
 * A person's Galaxy, opened by tapping their galaxy on Explore. Their stories are stars.
 * The flag at the top right reports someone else's galaxy (src/components/ReportModal.tsx).
 */
export default function GalaxyScreen() {
  const router = useRouter();
  const userId = useUserId();
  const [reporting, setReporting] = useState(false);
  // `topics`: the topic filter that was on in Explore, which starts on here too.
  const { id, name, topics: topicsFromExplore } = useLocalSearchParams<{ id: string; name?: string; topics?: string }>();
  // undefined = loading, null = this person doesn't exist
  const [galaxy, setGalaxy] = useState<Galaxy | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setGalaxy(undefined);
    setError(null);
    getGalaxy(id)
      .then(setGalaxy)
      .catch((e: Error) => setError(e.message));
  }, [id]);

  const title = galaxy ? galaxyDisplayName(galaxy.profile) : (name ?? "Galaxy");
  const description = galaxy?.profile.galaxy_description?.trim();
  const topics = useSkyTopics(galaxy?.stories, parseTopicsParam(topicsFromExplore));

  return (
    <View style={{ flex: 1, backgroundColor: colors.plum }}>
      {/* First, so the sky also runs under the top bar. */}
      <SkyBackground />
      <ScreenHeader
        title={title}
        left={<IconButton icon={BackIcon} label="Back" onPress={() => router.back()} />}
        right={
          galaxy && galaxy.profile.id !== userId ? (
            <IconButton
              icon={ReportIcon}
              label={`Report @${galaxy.profile.username}'s galaxy`}
              size={iconSize.sm + 2}
              onPress={() => setReporting(true)}
            />
          ) : undefined
        }
      />
      {galaxy && galaxy.profile.id !== userId && (
        <ReportModal
          visible={reporting}
          target={{ kind: "galaxy", userId: galaxy.profile.id, username: galaxy.profile.username }}
          onClose={() => setReporting(false)}
        />
      )}

      <View style={{ flex: 1 }}>
        <Breadcrumbs />

        {error ? (
          <Message text={error} />
        ) : galaxy === undefined ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator color={colors.daffodil} />
          </View>
        ) : galaxy === null ? (
          <Message text="This galaxy doesn't exist anymore." />
        ) : (
          <>
            {description ? (
              <Text
                style={[
                  typography.body,
                  { textAlign: "center", opacity: 0.85, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
                ]}
              >
                {description}
              </Text>
            ) : null}
            <SkyTopicFilter {...topics} />
            <TourTarget id="galaxy-sky" style={{ flex: 1 }}>
              <StorySky
                highlightThemes={topics.selected}
                personId={galaxy.profile.id}
                stories={galaxy.stories}
                storyRoute="/explore/story/[id]"
                emptyText="No stories here yet."
              />
            </TourTarget>
          </>
        )}
      </View>
    </View>
  );
}

function Message({ text }: { text: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
      <Text style={[typography.body, { textAlign: "center" }]}>{text}</Text>
    </View>
  );
}
