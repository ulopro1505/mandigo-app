import type { ReactElement, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type RefreshControlProps,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { breakpoint, radius, spacing, useTheme } from '../theme';

export function Screen({
  children,
  scroll = true,
  refreshControl,
}: {
  children: ReactNode;
  scroll?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= breakpoint.tablet;

  // On a desktop browser the same screens would otherwise stretch a line of text
  // across the whole monitor, so the column is capped and centred instead.
  const content = {
    padding: wide ? spacing.xl : spacing.lg,
    paddingBottom: spacing.xxl * 2,
    width: '100%' as const,
    maxWidth: wide ? 900 : undefined,
    alignSelf: 'center' as const,
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={wide ? [] : ['top']}>
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={content}
          refreshControl={refreshControl}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, ...content }}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: spacing.xl }}>
      <Text style={{ color: t.text, fontSize: 32, fontWeight: '700', letterSpacing: -0.8 }}>{title}</Text>
      {subtitle ? (
        <Text style={{ color: t.textMuted, fontSize: 15, marginTop: spacing.xs, lineHeight: 21 }}>{subtitle}</Text>
      ) : null}
    </View>
  );
}

export function Card({
  children,
  onPress,
  style,
  accent,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accent?: string;
}) {
  const t = useTheme();
  const body = (
    <View
      style={[
        {
          backgroundColor: t.surface,
          borderRadius: radius.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: t.border,
          padding: spacing.lg,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {accent ? (
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: accent }} />
      ) : null}
      {children}
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {body}
    </Pressable>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: spacing.xl,
        marginBottom: spacing.md,
      }}
    >
      <Text style={{ color: t.text, fontSize: 18, fontWeight: '600', letterSpacing: -0.3 }}>{children}</Text>
      {action}
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const isPrimary = variant === 'primary';
  const bg = isPrimary ? t.brand : variant === 'secondary' ? t.surfaceRaised : 'transparent';
  const fg = isPrimary ? '#FFFFFF' : t.text;
  const off = disabled || loading;

  return (
    <Pressable
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderRadius: radius.md,
          paddingVertical: 14,
          paddingHorizontal: spacing.lg,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: off ? 0.5 : pressed ? 0.85 : 1,
          borderWidth: variant === 'ghost' ? StyleSheet.hairlineWidth : 0,
          borderColor: t.border,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={{ color: fg, fontWeight: '600', fontSize: 15 }}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Badge({ label, color }: { label: string; color?: string }) {
  const t = useTheme();
  const c = color ?? t.textMuted;
  return (
    <View
      style={{
        backgroundColor: c + '22',
        borderRadius: radius.pill,
        paddingHorizontal: 10,
        paddingVertical: 4,
        alignSelf: 'flex-start',
      }}
    >
      <Text style={{ color: c, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function ProgressBar({ value, max, color }: { value: number; max: number; color?: string }) {
  const t = useTheme();
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <View style={{ height: 8, backgroundColor: t.surfaceRaised, borderRadius: radius.pill, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: color ?? t.brand, borderRadius: radius.pill }} />
    </View>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const t = useTheme();
  return (
    <Card style={{ flex: 1, minWidth: 140 }}>
      <Text style={{ color: t.textMuted, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: t.text, fontSize: 24, fontWeight: '700', marginTop: spacing.xs }}>{value}</Text>
      {hint ? <Text style={{ color: t.textFaint, fontSize: 12, marginTop: 2 }}>{hint}</Text> : null}
    </Card>
  );
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  const t = useTheme();
  return (
    <Card style={{ alignItems: 'center', paddingVertical: spacing.xxl }}>
      <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>{title}</Text>
      <Text style={{ color: t.textMuted, fontSize: 14, marginTop: spacing.xs, textAlign: 'center' }}>{message}</Text>
    </Card>
  );
}

export function Loading() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
      <ActivityIndicator color={t.brand} size="large" />
    </View>
  );
}
