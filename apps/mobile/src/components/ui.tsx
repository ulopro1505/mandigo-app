import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
  type RefreshControlProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { font, palette, radius, spacing, useLayout } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/* ------------------------------------------------------------- typography */

const variants = {
  display: { fontFamily: font.heavy, fontSize: 34, lineHeight: 40, letterSpacing: -1.2 },
  title: { fontFamily: font.heavy, fontSize: 26, lineHeight: 32, letterSpacing: -0.8 },
  heading: { fontFamily: font.bold, fontSize: 18, lineHeight: 24, letterSpacing: -0.3 },
  body: { fontFamily: font.medium, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  // Small, spaced capitals: section labels and metadata that should read as
  // structure rather than content.
  overline: {
    fontFamily: font.bold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.2,
    textTransform: 'uppercase' as const,
  },
  // Numbers are the point of a training app; they get their own weight.
  number: { fontFamily: font.heavy, fontSize: 28, lineHeight: 32, letterSpacing: -0.8 },
} satisfies Record<string, TextStyle>;

export type TxtVariant = keyof typeof variants;

export function Txt({
  variant = 'body',
  color,
  style,
  children,
  numberOfLines,
}: {
  variant?: TxtVariant;
  color?: string;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[variants[variant], { color: color ?? palette.text }, style]}
    >
      {children}
    </Text>
  );
}

/* --------------------------------------------------------------- layout */

/** A scrollable page. On a phone it respects the notch and pads to the edge;
 *  in a browser the sidebar sits beside it, so it drops the safe area and caps
 *  the reading width. */
export function Screen({
  children,
  scroll = true,
  refreshControl,
  maxWidth = 1120,
}: {
  children: ReactNode;
  scroll?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
  maxWidth?: number;
}) {
  const { wide } = useLayout();

  const content: ViewStyle = {
    paddingHorizontal: wide ? spacing.xxl : 20,
    paddingTop: wide ? spacing.xxl : spacing.md,
    paddingBottom: wide ? spacing.xxxl : 120,
    width: '100%',
    maxWidth: wide ? maxWidth : undefined,
    alignSelf: 'center',
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }} edges={wide ? [] : ['top']}>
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
        <View style={[{ flex: 1 }, content]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/** Side by side on a wide screen, stacked on a phone. The web layout's
 *  multi-column pages are built from this rather than from separate files, so
 *  the two can never show different data. */
export function Columns({
  children,
  ratio = [3, 2],
  gap = spacing.xl,
}: {
  children: [ReactNode, ReactNode];
  ratio?: [number, number];
  gap?: number;
}) {
  const { wide } = useLayout();
  if (!wide) {
    return (
      <View style={{ gap }}>
        {children[0]}
        {children[1]}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', gap, alignItems: 'flex-start' }}>
      <View style={{ flex: ratio[0], minWidth: 0, gap }}>{children[0]}</View>
      <View style={{ flex: ratio[1], minWidth: 0, gap }}>{children[1]}</View>
    </View>
  );
}

export function PageHeader({
  title,
  subtitle,
  overline,
  right,
}: {
  title: string;
  subtitle?: string;
  overline?: string;
  right?: ReactNode;
}) {
  const { wide } = useLayout();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: spacing.lg,
        marginBottom: wide ? spacing.xxl : spacing.xl,
      }}
    >
      <View style={{ flex: 1 }}>
        {overline ? (
          <Txt variant="overline" color={palette.textMuted} style={{ marginBottom: 6 }}>
            {overline}
          </Txt>
        ) : null}
        <Txt variant={wide ? 'display' : 'title'}>{title}</Txt>
        {subtitle ? (
          <Txt color={palette.textMuted} style={{ marginTop: spacing.xs }}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function SectionTitle({
  children,
  action,
  onAction,
}: {
  children: ReactNode;
  action?: string;
  onAction?: () => void;
}) {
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
      <Txt variant="heading">{children}</Txt>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={10}>
          <Txt variant="label" color={palette.textMuted}>
            {action}
          </Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------------------------------------------------------------- surfaces */

/** The basic tile. `highlight` gives it a volt edge -- reserved for the one
 *  thing on a screen the member should act on next. */
export function Card({
  children,
  onPress,
  style,
  highlight,
  padded = true,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  highlight?: boolean;
  padded?: boolean;
}) {
  const body = (
    <View
      style={[
        {
          backgroundColor: palette.surface,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: highlight ? 'rgba(200,255,61,0.35)' : palette.border,
          padding: padded ? 18 : 0,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }], opacity: pressed ? 0.9 : 1 })}
    >
      {body}
    </Pressable>
  );
}

/** An icon in a tinted rounded square -- how the app marks a row's kind
 *  without a coloured stripe or a wall of text. */
export function IconTile({
  name,
  color = palette.volt,
  size = 40,
}: {
  name: IconName;
  color?: string;
  size?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        backgroundColor: color === palette.volt ? palette.voltSoft : color + '1F',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={name} size={size * 0.48} color={color} />
    </View>
  );
}

/* ----------------------------------------------------------------- actions */

export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel="Back"
      hitSlop={8}
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name="chevron-back" size={20} color={palette.text} />
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  style,
  size = 'md',
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  size?: 'sm' | 'md';
}) {
  const bg =
    variant === 'primary' ? palette.volt : variant === 'secondary' ? palette.surfaceHigh : 'transparent';
  const fg = variant === 'primary' ? palette.voltText : palette.text;
  const off = disabled || loading;

  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderRadius: radius.pill,
          paddingVertical: size === 'sm' ? 9 : 15,
          paddingHorizontal: size === 'sm' ? spacing.lg : spacing.xl,
          flexDirection: 'row',
          gap: spacing.sm,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: off ? 0.45 : 1,
          transform: [{ scale: pressed && !off ? 0.97 : 1 }],
          borderWidth: variant === 'ghost' ? 1 : 0,
          borderColor: palette.borderStrong,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={size === 'sm' ? 15 : 18} color={fg} /> : null}
          <Text style={{ color: fg, fontFamily: font.bold, fontSize: size === 'sm' ? 13 : 15 }}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** A segmented control: two or three mutually exclusive views of one page. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: palette.surface,
        borderRadius: radius.pill,
        padding: 4,
        borderWidth: 1,
        borderColor: palette.border,
      }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={{
              flex: 1,
              paddingVertical: 10,
              borderRadius: radius.pill,
              alignItems: 'center',
              backgroundColor: on ? palette.surfaceHigh : 'transparent',
            }}
          >
            <Txt variant="label" color={on ? palette.text : palette.textMuted}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/* -------------------------------------------------------------------- data */

/** A small pill. With `color`, a dot in that colour leads the text -- enough
 *  to carry meaning without tinting the whole chip. */
export function Chip({ label, color, solid }: { label: string; color?: string; solid?: boolean }) {
  if (solid) {
    return (
      <View
        style={{
          backgroundColor: color ?? palette.volt,
          borderRadius: radius.pill,
          paddingHorizontal: 10,
          paddingVertical: 4,
          alignSelf: 'flex-start',
        }}
      >
        <Txt variant="caption" color={palette.voltText} style={{ fontFamily: font.bold }}>
          {label}
        </Txt>
      </View>
    );
  }
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: palette.surfaceRaised,
        borderRadius: radius.pill,
        paddingHorizontal: 10,
        paddingVertical: 5,
        alignSelf: 'flex-start',
      }}
    >
      {color ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} /> : null}
      <Txt variant="caption" color={palette.textMuted} style={{ fontFamily: font.semibold }}>
        {label}
      </Txt>
    </View>
  );
}

/** A number with its label underneath -- the unit of every stats row. */
export function Metric({
  value,
  unit,
  label,
  color,
}: {
  value: string | number;
  unit?: string;
  label: string;
  color?: string;
}) {
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
        <Txt variant="number" color={color}>
          {value}
        </Txt>
        {unit ? (
          <Txt variant="caption" color={palette.textMuted}>
            {unit}
          </Txt>
        ) : null}
      </View>
      <Txt variant="caption" color={palette.textMuted} style={{ marginTop: 2 }}>
        {label}
      </Txt>
    </View>
  );
}

export function ProgressBar({
  value,
  max,
  color = palette.volt,
  height = 6,
}: {
  value: number;
  max: number;
  color?: string;
  height?: number;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <View
      style={{ height, backgroundColor: palette.surfaceHigh, borderRadius: radius.pill, overflow: 'hidden' }}
    >
      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: color, borderRadius: radius.pill }} />
    </View>
  );
}

/** A circular progress ring with anything in the middle. */
export function Ring({
  value,
  max,
  size = 72,
  stroke = 7,
  color = palette.volt,
  children,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={palette.surfaceHigh} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - pct)}
        />
      </Svg>
      {children}
    </View>
  );
}

/** The tick on the right of a checklist row: big enough to hit with a thumb
 *  between sets. */
export function CheckCircle({
  done,
  onPress,
  busy,
  label,
}: {
  done: boolean;
  onPress?: () => void;
  busy?: boolean;
  label: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress || busy}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, busy: !!busy }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: done ? palette.volt : 'transparent',
        borderWidth: done ? 0 : 2,
        borderColor: palette.surfaceHigh,
        transform: [{ scale: pressed ? 0.9 : 1 }],
      })}
    >
      {busy ? (
        <ActivityIndicator size="small" color={done ? palette.voltText : palette.volt} />
      ) : done ? (
        <Ionicons name="checkmark" size={20} color={palette.voltText} />
      ) : null}
    </Pressable>
  );
}

/* ------------------------------------------------------------------ states */

export function EmptyState({
  title,
  message,
  icon = 'sparkles-outline',
}: {
  title: string;
  message: string;
  icon?: IconName;
}) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: spacing.xxl }}>
      <IconTile name={icon} color={palette.textMuted} size={44} />
      <Txt variant="heading" style={{ marginTop: spacing.lg, textAlign: 'center' }}>
        {title}
      </Txt>
      <Txt color={palette.textMuted} style={{ marginTop: spacing.xs, textAlign: 'center', maxWidth: 320 }}>
        {message}
      </Txt>
    </Card>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.bg }}>
      <ActivityIndicator color={palette.volt} size="large" />
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <Txt variant="label" color={palette.red} style={{ marginTop: spacing.lg }}>
      {children}
    </Txt>
  );
}
