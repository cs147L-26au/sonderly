import { Tabs } from "expo-router";
import type { BottomTabBarButtonProps } from "expo-router/tabs";
import { Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CreateStoryIcon, ExploreIcon, HomeIcon } from "../../components/icons";
import { TourProvider, TourTarget } from "../../lib/tour";
import { colors } from "../../constants/colors";
import { iconSize, spacing } from "../../constants/spacing";
import { fonts } from "../../constants/typography";

/** Tall enough for an icon with its label under it, on phones with no home indicator. */
const MIN_BAR_HEIGHT = 60;
/** The navigation library's own bar height, above the home indicator. */
const DEFAULT_BAR_HEIGHT = 49;

/**
 * Bottom tab navigation (ticket S1-12), following the med-fi:
 * three tabs, in this order: Your Stories, Share, Explore, each an icon with
 * a short label under it (Home, Add, Explore).
 * Notifications (activity) is opened from the bell in the Your Stories header
 * instead of a tab.
 *
 * Shown only when logged in (see src/app/_layout.tsx).
 *
 * Each tab is a folder with its own stack, so screens opened from it (a
 * Galaxy, a story) keep the tab bar:
 *   (home)/   index (Your Stories), activity (Notifications), story/[id],
 *             reply/[id], comments/[id], thread/[id] (a comment's conversation),
 *             record (answer a story's prompt yourself)
 *   share/    index (pick a topic and prompt), record (record your story)
 *   explore/  index, galaxy/[id], story/[id], reply/[id], comments/[id], thread/[id], record
 * Put any new screen inside the tab it's opened from, not at the top level,
 * or it will cover the tab bar.
 *
 * TourProvider draws the onboarding tour (src/lib/tour.tsx) over all of this,
 * tab bar included, the first time someone logs in.
 */
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <TourProvider>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.daffodil,
        tabBarInactiveTintColor: colors.white,
        tabBarStyle: {
          backgroundColor: colors.plum,
          borderTopWidth: 0,
          height: Math.max(DEFAULT_BAR_HEIGHT + insets.bottom, MIN_BAR_HEIGHT),
          // The height already includes the home-indicator area. Without
          // this it's also added as bottom padding, which pushes the icons up.
          paddingBottom: 0,
        },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12, marginTop: spacing.xxs },
        tabBarButton: CenteredTabButton,
        sceneStyle: { backgroundColor: colors.plum },
      }}
    >
      <Tabs.Screen
        name="(home)"
        options={{
          title: "Your Stories",
          tabBarLabel: "Home",
          tabBarAccessibilityLabel: "Your Stories",
          tabBarIcon: ({ color }) => <HomeIcon size={iconSize.lg} color={color} />,
        }}
      />
      <Tabs.Screen
        name="share"
        options={{
          title: "Share",
          tabBarLabel: "Add",
          tabBarAccessibilityLabel: "Share a story",
          tabBarIcon: ({ color }) => <CreateStoryIcon size={iconSize.lg} color={color} />,
          tabBarButton: (props) => (
            <CenteredTabButton {...props}>
              {/* Just the icon and label, so the tour's spotlight stays small and on screen */}
              <TourTarget id="tab-share" style={{ alignItems: "center", alignSelf: "center" }}>
                {props.children}
              </TourTarget>
            </CenteredTabButton>
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: "Explore",
          tabBarAccessibilityLabel: "Explore",
          tabBarIcon: ({ color }) => <ExploreIcon size={iconSize.lg} color={color} />,
          tabBarButton: (props) => (
            <CenteredTabButton {...props}>
              {/* Just the icon and label, so the tour's spotlight stays small and on screen */}
              <TourTarget id="tab-explore" style={{ alignItems: "center", alignSelf: "center" }}>
                {props.children}
              </TourTarget>
            </CenteredTabButton>
          ),
        }}
      />
    </Tabs>
    </TourProvider>
  );
}

/**
 * The library's tab button always puts the icon and label at the top of the
 * tab. This one centers them in the full height of the bar instead.
 */
// href, pressOpacity and hoverEffect only matter on web; ref isn't needed.
function CenteredTabButton({ style, children, href, pressOpacity, hoverEffect, ref, ...rest }: BottomTabBarButtonProps) {
  return (
    <Pressable {...rest} style={[style, { flex: 1, justifyContent: "center" }]}>
      {children}
    </Pressable>
  );
}
