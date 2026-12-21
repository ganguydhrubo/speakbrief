import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { S } from '../strings.ts';
import { space, useTheme } from '../theme.ts';
import { Icon, Txt, tap, type IconName } from '../ui.tsx';

const TABS: { key: 'home' | 'practice' | 'progress'; href: '/' | '/practice' | '/progress'; icon: IconName }[] = [
  { key: 'home', href: '/', icon: 'home' },
  { key: 'practice', href: '/practice', icon: 'grid' },
  { key: 'progress', href: '/progress', icon: 'chart' },
];

export function BottomNav({ active }: { active: 'home' | 'practice' | 'progress' }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.ground, marginHorizontal: -space.xl, marginBottom: -space.m, paddingHorizontal: space.m }}>
      {TABS.map((t) => {
        const on = t.key === active;
        return (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={S.tabs[t.key]}
            onPress={() => {
              if (on) return;
              tap('select');
              router.replace(t.href);
            }}
            style={{ flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <Icon name={t.icon} color={on ? c.accent : c.soft} />
            <Txt v="label" maxFontSizeMultiplier={1.3} color={on ? c.accent : c.soft}>
              {S.tabs[t.key]}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
