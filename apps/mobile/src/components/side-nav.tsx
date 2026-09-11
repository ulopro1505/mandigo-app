import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { breakpoint, radius, spacing, useTheme } from '@/theme';

/* Expo SDK 57 vendors React Navigation inside expo-router, so there is no
   @react-navigation/bottom-tabs package to import the props type from. Deriving
   it from the public Tabs component avoids reaching into expo-router/build,
   which is free to move between patch releases. */
type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Icon per route, kept here so the tab bar and the sidebar cannot drift. */
const icons: Record<string, keyof typeof Ionicons.glyphMap> = {
  index: 'grid-outline',
  tasks: 'checkbox-outline',
  calendar: 'calendar-outline',
  fitness: 'barbell-outline',
  nutrition: 'restaurant-outline',
};

/** One tab bar that renders as a bottom bar on a phone and as a left sidebar on
 *  a wide screen -- the same app served to both, which is what "opens as a
 *  website on desktop" means here. Driven by width, not platform, so a rotated
 *  tablet and a narrow browser window both get the layout that fits. */
export function AdaptiveTabBar({ state, descriptors, navigation }: TabBarProps) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= breakpoint.tablet;

  const items = state.routes.map((route, index) => {
    const { options } = descriptors[route.key];
    const label = (options.title ?? route.name) as string;
    const focused = state.index === index;

    function onPress() {
      const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
    }

    return { key: route.key, name: route.name, label, focused, onPress };
  });

  if (!wide) {
    return (
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: t.surface,
          borderTopColor: t.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          paddingBottom: spacing.lg,
          paddingTop: spacing.sm,
        }}
      >
        {items.map((item) => (
          <Pressable
            key={item.key}
            onPress={item.onPress}
            accessibilityRole="button"
            accessibilityState={item.focused ? { selected: true } : {}}
            style={{ flex: 1, alignItems: 'center', gap: 3 }}
          >
            <Ionicons
              name={icons[item.name] ?? 'ellipse-outline'}
              size={22}
              color={item.focused ? t.brand : t.textFaint}
            />
            <Text
              style={{
                color: item.focused ? t.brand : t.textFaint,
                fontSize: 11,
                fontWeight: '600',
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
    );
  }

  return (
    <View
      style={{
        width: 240,
        backgroundColor: t.surface,
        borderRightColor: t.border,
        borderRightWidth: StyleSheet.hairlineWidth,
        padding: spacing.md,
        gap: 2,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.lg,
        }}
      >
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: radius.md,
            backgroundColor: t.brand,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: t.brandText, fontWeight: '800', fontSize: 15 }}>M</Text>
        </View>
        <View>
          <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>Mandigo</Text>
          <Text style={{ color: t.textMuted, fontSize: 11 }}>Personal OS</Text>
        </View>
      </View>

      {items.map((item) => (
        <Pressable
          key={item.key}
          onPress={item.onPress}
          accessibilityRole="button"
          accessibilityState={item.focused ? { selected: true } : {}}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            paddingHorizontal: spacing.md,
            paddingVertical: 10,
            borderRadius: radius.md,
            backgroundColor: item.focused ? t.accent : 'transparent',
          }}
        >
          <Ionicons
            name={icons[item.name] ?? 'ellipse-outline'}
            size={19}
            color={item.focused ? t.accentText : t.textMuted}
          />
          <Text
            style={{
              color: item.focused ? t.accentText : t.textMuted,
              fontSize: 14,
              fontWeight: item.focused ? '600' : '500',
            }}
          >
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
