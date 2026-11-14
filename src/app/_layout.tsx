import { Tabs } from "expo-router";

import { CreateStoryIcon, ExploreIcon, HomeIcon } from "../components/icons";
import { colors } from "../constants/colors";
import { iconSize } from "../constants/spacing";

/**
 * Bottom tab navigation (ticket S1-12), following the med-fi:
 * three icon-only tabs, in this order: Your Stories, Share, Explore.
 * Activity is opened from the bell in the Your Stories header instead of a tab.
 *
 * Each tab is a file in src/app/ with the same name as its `name` below.
 * To add a screen that should NOT appear as a tab (e.g. a story player),
 * add <Tabs.Screen name="that-file" options={{ href: null }} /> at the bottom.
 */
export default function RootLayout() {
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
        name="index"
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
      <Tabs.Screen
        name="username"
        options={{ href: null, tabBarStyle: { display: "none" } }} // first-launch screen, no tab bar
      />
    </Tabs>
  );
}
