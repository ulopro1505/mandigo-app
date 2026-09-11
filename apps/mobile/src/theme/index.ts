// The design language from docs/PRD.md: premium SaaS, minimal, rounded cards,
// purple and blue accents, dark and light mode.
//
// These are hex conversions of the oklch tokens in
// apps/backoffice/app/globals.css -- React Native has no oklch, so the two apps
// keep the same palette by keeping these two files in step.

import { useColorScheme } from 'react-native';

export const lightTheme = {
  mode: 'light' as const,

  bg: '#FCFCFD',
  surface: '#FFFFFF',
  surfaceRaised: '#F2F2F6',
  border: '#E5E5EB',

  text: '#22232C',
  textMuted: '#71717F',
  textFaint: '#9A9AA8',

  brand: '#7C3AED',
  brandText: '#FFFFFF',
  accent: '#EFEBFB',
  accentText: '#48269B',

  blue: '#3B82F6',
  green: '#16A34A',
  amber: '#E8940F',
  red: '#DC2626',

  overlay: 'rgba(0,0,0,0.35)',
};

export const darkTheme: typeof lightTheme = {
  mode: 'dark' as unknown as 'light',

  bg: '#191A21',
  surface: '#24252E',
  surfaceRaised: '#33343E',
  border: 'rgba(255,255,255,0.10)',

  text: '#F6F6F8',
  textMuted: '#A1A1AF',
  textFaint: '#7C7C8C',

  brand: '#A78BFA',
  brandText: '#1A1B22',
  accent: '#35304A',
  accentText: '#E4DBFB',

  blue: '#60A5FA',
  green: '#4ADE80',
  amber: '#FBBF24',
  red: '#F87171',

  overlay: 'rgba(0,0,0,0.6)',
};

export type Theme = Omit<typeof lightTheme, 'mode'> & { mode: 'dark' | 'light' };

export function useTheme(): Theme {
  return (useColorScheme() === 'dark' ? darkTheme : lightTheme) as Theme;
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
};

/** Widths at which the web build stops being a phone layout. */
export const breakpoint = {
  tablet: 768,
  desktop: 1100,
};

export const categoryColor: Record<string, string> = {
  general: '#3B82F6',
  fitness: '#7C3AED',
  nutrition: '#16A34A',
  work: '#E8940F',
  school: '#60A5FA',
};
