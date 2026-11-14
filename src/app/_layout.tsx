import { Tabs } from "expo-router";

import {
  ActivityIcon,
  CreateStoryIcon,
  ExploreIcon,
  YourStoriesIcon,
} from "../components/icons";
import { colors } from "../constants/colors";
import { iconSize } from "../constants/spacing";

/**
 * Bottom tab navigation (ticket S1-12): Your Stories, Explore, Share, Activity.
 *
 * Each tab is a file in src/app/ with the same name as its `name` below.
 * To add a screen that should NOT appear as a tab (e.g. a story player),
 * add <Tabs.Screen name="that-file" options={{ href: null }} /> here,
 * or put it in its own folder with a Stack layout.
 */
export default function RootLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.daffodil,
        tabBarInactiveTintColor: "rgba(255, 255, 255, 0.7)", // white at 70%, readable on plum
        tabBarStyle: {
          backgroundColor: colors.plum,
          borderTopColor: "rgba(255, 255, 255, 0.12)",
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
        sceneStyle: { backgroundColor: colors.plum },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Your Stories",
          tabBarAccessibilityLabel: "Your Stories",
          tabBarIcon: ({ color, focused }) => (
            <YourStoriesIcon size={iconSize.md} color={color} fill={focused ? color : "transparent"} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: "Explore",
          tabBarAccessibilityLabel: "Explore stories",
          tabBarIcon: ({ color }) => <ExploreIcon size={iconSize.md} color={color} />,
        }}
      />
      <Tabs.Screen
        name="share"
        options={{
          title: "Share",
          tabBarAccessibilityLabel: "Share a story",
          tabBarIcon: ({ color }) => <CreateStoryIcon size={iconSize.md} color={color} />,
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          title: "Activity",
          tabBarAccessibilityLabel: "Activity",
          tabBarIcon: ({ color, focused }) => (
            <ActivityIcon size={iconSize.md} color={color} fill={focused ? color : "transparent"} />
          ),
        }}
      />

      {/* Not tabs: hidden from the tab bar */}
      <Tabs.Screen
        name="username"
        options={{ href: null, tabBarStyle: { display: "none" } }} // first-launch screen, no tab bar
      />
    </Tabs>
  );
}
