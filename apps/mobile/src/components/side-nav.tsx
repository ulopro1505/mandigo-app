import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { font, palette, radius, spacing, useLayout } from '@/theme';
import { Txt, type IconName } from './ui';

/* Expo SDK 57 vendors React Navigation inside expo-router, so the props type is
   derived from the public Tabs component instead of reaching into its build. */
type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** What appears in the bar, in order. Routes not listed here (task detail,
 *  the old calendar) still exist but are reached from inside a page. */
const ITEMS: Record<string, { label: string; icon: IconName; iconOn: IconName }> = {
  index: { label: 'Today', icon: 'home-outline', iconOn: 'home' },
  fitness: { label: 'Training', icon: 'barbell-outline', iconOn: 'barbell' },
  nutrition: { label: 'Nutrition', icon: 'restaurant-outline', iconOn: 'restaurant' },
  tasks: { label: 'Tasks', icon: 'checkbox-outline', iconOn: 'checkbox' },
  profile: { label: 'Profile', icon: 'person-outline', iconOn: 'person' },
};

/** A phone gets a bottom bar; a browser gets a sidebar. Two different
 *  components rather than one stretched: a 72px-wide bottom bar spread across
 *  a monitor looks like an accident. */
export function AdaptiveTabBar({ state, navigation }: TabBarProps) {
  const { wide } = useLayout();

  const items = state.routes
    .filter((route) => ITEMS[route.name])
    .map((route) => {
      const focused = state.routes[state.index]?.key === route.key;
      const onPress = () => {
        const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
      };
      return { key: route.key, ...ITEMS[route.name], focused, onPress };
    });

  return wide ? <Sidebar items={items} /> : <BottomBar items={items} />;
}

type Item = { key: string; label: string; icon: IconName; iconOn: IconName; focused: boolean; onPress: () => void };

function BottomBar({ items }: { items: Item[] }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: palette.bg,
        borderTopWidth: 1,
        borderTopColor: palette.border,
        paddingTop: 10,
        paddingBottom: Math.max(insets.bottom, 12),
      }}
    >
      {items.map((item) => (
        <Pressable
          key={item.key}
          onPress={item.onPress}
          accessibilityRole="tab"
          accessibilityState={{ selected: item.focused }}
          accessibilityLabel={item.label}
          style={{ flex: 1, alignItems: 'center', gap: 4 }}
        >
          <Ionicons
            name={item.focused ? item.iconOn : item.icon}
            size={23}
            color={item.focused ? palette.volt : palette.textFaint}
          />
          <Txt
            variant="caption"
            color={item.focused ? palette.text : palette.textFaint}
            style={{ fontSize: 11, fontFamily: item.focused ? font.bold : font.medium }}
          >
            {item.label}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

function Sidebar({ items }: { items: Item[] }) {
  const { profile, signOut } = useAuth();
  const name = profile?.full_name ?? profile?.email ?? 'Member';

  return (
    <View
      style={{
        width: 248,
        backgroundColor: palette.bg,
        borderRightWidth: 1,
        borderRightColor: palette.border,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.xl,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: 6 }}>
        <Logo />
        <Txt variant="heading" style={{ letterSpacing: -0.4 }}>
          Mandigo
        </Txt>
      </View>

      <View style={{ marginTop: spacing.xxl, gap: 4 }}>
        {items.map((item) => (
          <Pressable
            key={item.key}
            onPress={item.onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: item.focused }}
            style={({ hovered }: { hovered?: boolean; pressed: boolean }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              paddingHorizontal: spacing.md,
              paddingVertical: 11,
              borderRadius: radius.md,
              backgroundColor: item.focused
                ? palette.surfaceRaised
                : hovered
                  ? palette.surface
                  : 'transparent',
            })}
          >
            <Ionicons
              name={item.focused ? item.iconOn : item.icon}
              size={20}
              color={item.focused ? palette.volt : palette.textMuted}
            />
            <Txt variant="label" color={item.focused ? palette.text : palette.textMuted}>
              {item.label}
            </Txt>
          </Pressable>
        ))}
      </View>

      <View
        style={{
          marginTop: 'auto',
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radius.md,
          backgroundColor: palette.surface,
          borderWidth: 1,
          borderColor: palette.border,
        }}
      >
        <Avatar name={name} size={34} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt variant="label" numberOfLines={1}>
            {name}
          </Txt>
          <Txt variant="caption" color={palette.textMuted} numberOfLines={1}>
            {profile?.email ?? ''}
          </Txt>
        </View>
        <Pressable onPress={signOut} hitSlop={8} accessibilityLabel="Sign out">
          <Ionicons name="log-out-outline" size={19} color={palette.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: palette.volt,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Txt style={{ fontFamily: font.heavy, fontSize: size * 0.5, lineHeight: size * 0.6 }} color={palette.voltText}>
        M
      </Txt>
    </View>
  );
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initial = name.trim().charAt(0).toUpperCase() || 'M';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: palette.surfaceHigh,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Txt style={{ fontFamily: font.bold, fontSize: size * 0.42 }}>{initial}</Txt>
    </View>
  );
}
