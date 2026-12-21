import { useColorScheme } from 'react-native';
import { useStore } from './store';

import { palettes, type Palette } from './palette.ts';

export { palettes, type Palette };

export function useTheme(): { c: Palette; dark: boolean } {
  const system = useColorScheme();
  const choice = useStore((s) => s.settings.theme);
  const dark = choice === 'system' ? system === 'dark' : choice === 'dark';
  return { c: dark ? palettes.dark : palettes.light, dark };
}

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, huge: 48 } as const;
export const radius = { s: 12, m: 20, l: 28, pill: 999 } as const;

// Inter throughout, tight headings and wide small labels, as on the website. The family
// names match the files loaded in fonts.ts.
// Sizes are in scalable units: the phone's large-text setting grows them. Display sizes cap
// their growth (maxFontSizeMultiplier on the Text component) so a heading never pushes the
// one main button off a 5-inch screen.
export const type = {
  display: { fontFamily: 'Inter_700Bold', fontSize: 42, lineHeight: 46, fontWeight: '700' as const, letterSpacing: -2.2 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 28, lineHeight: 33, fontWeight: '700' as const, letterSpacing: -1.2 },
  heading: { fontFamily: 'Inter_600SemiBold', fontSize: 20, lineHeight: 26, fontWeight: '600' as const, letterSpacing: -0.6 },
  body: { fontFamily: 'Inter_400Regular', fontSize: 17, lineHeight: 26, fontWeight: '400' as const, letterSpacing: -0.2 },
  strong: { fontFamily: 'Inter_600SemiBold', fontSize: 17, lineHeight: 25, fontWeight: '600' as const, letterSpacing: -0.3 },
  small: { fontFamily: 'Inter_500Medium', fontSize: 14, lineHeight: 20, fontWeight: '500' as const, letterSpacing: -0.1 },
  label: { fontFamily: 'Inter_700Bold', fontSize: 12.5, lineHeight: 16, fontWeight: '700' as const, letterSpacing: 1.5 },
} as const;

// The smallest touch target, in line with Android's 48dp guidance.
export const TOUCH = 48;

export const springs = {
  snappy: { duration: 200, dampingRatio: 0.92 },
  smooth: { duration: 420, dampingRatio: 0.96 },
  bouncy: { duration: 520, dampingRatio: 0.72 },
} as const;
export const depth = (c: Palette, lifted = false) => ({
  shadowColor: c.shadow, shadowOffset: { width: 0, height: lifted ? 9 : 4 },
  shadowOpacity: lifted ? 0.19 : 0.08, shadowRadius: lifted ? 13 : 7,
  elevation: lifted ? 6 : 2,
});
