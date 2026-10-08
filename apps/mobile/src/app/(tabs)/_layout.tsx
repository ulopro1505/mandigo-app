import { Tabs } from 'expo-router';

import { AdaptiveTabBar } from '@/components/side-nav';
import { useLayout } from '@/theme';

export default function TabsLayout() {
  // In a browser the bar becomes a left sidebar, so the navigator has to lay its
  // children out in a row instead of stacking them.
  const { wide } = useLayout();

  return (
    <Tabs
      tabBar={(props) => <AdaptiveTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="fitness" options={{ title: 'Training' }} />
      <Tabs.Screen name="nutrition" options={{ title: 'Nutrition' }} />
      <Tabs.Screen name="tasks" options={{ title: 'Tasks' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      {/* Training already has a calendar view; this stays reachable by URL but
          out of the bar, so the member has one place to look, not two. */}
      <Tabs.Screen name="calendar" options={{ href: null }} />
    </Tabs>
  );
}
