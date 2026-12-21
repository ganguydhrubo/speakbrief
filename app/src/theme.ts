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
export const radius = { s: 10, m: 16, l: 24, pill: 999 } as const;

// Sizes are in scalable units: the phone's large-text setting grows them. Display sizes cap
// their growth (maxFontSizeMultiplier on the Text component) so a heading never pushes the
// one main button off a 5-inch screen.
export const type = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '800' as const, letterSpacing: -0.5 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '800' as const, letterSpacing: -0.3 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const },
  body: { fontSize: 17, lineHeight: 25, fontWeight: '400' as const },
  strong: { fontSize: 17, lineHeight: 25, fontWeight: '700' as const },
  small: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const },
  label: { fontSize: 13, lineHeight: 16, fontWeight: '700' as const, letterSpacing: 0.6 },
} as const;

// The smallest touch target, in line with Android's 48dp guidance.
export const TOUCH = 48;
