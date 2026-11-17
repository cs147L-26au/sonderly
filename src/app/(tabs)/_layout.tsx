import { Tabs } from "expo-router";

import { CreateStoryIcon, ExploreIcon, HomeIcon } from "../../components/icons";
import { colors } from "../../constants/colors";
import { iconSize } from "../../constants/spacing";

/**
 * Bottom tab navigation (ticket S1-12), following the med-fi:
 * three icon-only tabs, in this order: Your Stories, Share, Explore.
 * Activity is opened from the bell in the Your Stories header instead of a tab.
 *
 * Shown only when logged in (see src/app/_layout.tsx).
 *
 * Your Stories and Explore are folders, each with its own stack, so screens
 * opened from them (a Galaxy, a story) keep the tab bar:
 *   (home)/   index (Your Stories), story/[id]
 *   explore/  index, galaxy/[id], story/[id]
 * Put any new screen inside the tab it's opened from, not at the top level,
 * or it will cover the tab bar.
 */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false, // icon-only, like the med-fi; names are still read by screen readers
        tabBarActiveTintColor: colors.daffodil,
        tabBarInactiveTintColor: colors.white,
        tabBarStyle: {
          backgroundColor: colors.plum,
          borderTopWidth: 0,
        },
        tabBarItemStyle: { paddingTop: 8 },
        sceneStyle: { backgroundColor: colors.plum },
      }}
    >
      <Tabs.Screen
        name="(home)"
        options={{
          title: "Your Stories",
          tabBarAccessibilityLabel: "Your Stories",
          tabBarIcon: ({ color }) => <HomeIcon size={iconSize.lg} color={color} />,
        }}
      />
      <Tabs.Screen
        name="share"
        options={{
          title: "Share",
          tabBarAccessibilityLabel: "Share a story",
          tabBarIcon: ({ color }) => <CreateStoryIcon size={iconSize.lg} color={color} />,
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: "Explore",
          tabBarAccessibilityLabel: "Explore",
          tabBarIcon: ({ color }) => <ExploreIcon size={iconSize.lg} color={color} />,
        }}
      />

      {/* Not tabs: hidden from the tab bar */}
      <Tabs.Screen name="activity" options={{ href: null }} />
      <Tabs.Screen name="saved" options={{ href: null }} />
    </Tabs>
  );
}
