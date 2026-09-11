import { Tabs } from 'expo-router';
import { useWindowDimensions } from 'react-native';

import { AdaptiveTabBar } from '@/components/side-nav';
import { breakpoint } from '@/theme';

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  // On a wide screen the bar becomes a left sidebar, so the navigator has to lay
  // its children out in a row instead of stacking them.
  const wide = width >= breakpoint.tablet;

  return (
    <Tabs
      tabBar={(props) => <AdaptiveTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="tasks" options={{ title: 'Tasks' }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar' }} />
      <Tabs.Screen name="fitness" options={{ title: 'Training' }} />
      <Tabs.Screen name="nutrition" options={{ title: 'Nutrition' }} />
    </Tabs>
  );
}
