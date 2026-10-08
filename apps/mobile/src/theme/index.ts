// Mandigo's visual system.
//
// One look, not two: a near-black ground, one electric accent, and big confident
// numbers. Training apps are used in gyms and at night, where a dark UI is easier
// on the eyes and makes progress colour pop -- so the app commits to dark rather
// than splitting its attention between two half-tuned themes.
//
// The accent ("volt") is used sparingly and only for things that mean "act" or
// "done": primary buttons, completed sets, the active tab. Everything else is
// greyscale, which is what keeps the screen calm.

import { useWindowDimensions } from 'react-native';

export const palette = {
  bg: '#0A0A0B',
  surface: '#141416',
  surfaceRaised: '#1C1C1F',
  surfaceHigh: '#26262A',
  border: 'rgba(255,255,255,0.07)',
  borderStrong: 'rgba(255,255,255,0.12)',

  text: '#F5F5F7',
  textMuted: '#9A9AA1',
  textFaint: '#5C5C63',

  volt: '#C8FF3D',
  voltText: '#0A0A0B',
  voltSoft: 'rgba(200,255,61,0.12)',

  // Data colours: one per macro, so a bar is readable without its label.
  coral: '#FF7A59',
  sky: '#5AC8FA',
  sun: '#FFD60A',
  red: '#FF453A',

  overlay: 'rgba(0,0,0,0.6)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
};

/** Font families, one per weight. Custom fonts on React Native ignore
 *  fontWeight, so the weight has to be chosen by family name. Loaded in
 *  app/_layout.tsx before anything renders. */
export const font = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  heavy: 'Manrope_800ExtraBold',
};

/** Widths at which the layout changes shape, not just size. */
export const breakpoint = {
  tablet: 768,
  desktop: 1100,
};

/** Phone layout below 768px; the desktop layout -- sidebar, multi-column
 *  grids -- at or above it. Driven by width, not platform, so a narrow browser
 *  window gets the phone layout and a tablet gets the wide one. */
export function useLayout() {
  const { width } = useWindowDimensions();
  return {
    width,
    wide: width >= breakpoint.tablet,
    desktop: width >= breakpoint.desktop,
  };
}

export const categoryColor: Record<string, string> = {
  general: palette.textMuted,
  fitness: palette.volt,
  nutrition: palette.coral,
  work: palette.sky,
  school: palette.sun,
};
