import { router } from 'expo-router';
import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, useReducedMotion } from 'react-native-reanimated';
import { Pressable, View } from 'react-native';
import { S } from '../strings.ts';
import { springs, depth, useTheme } from '../theme.ts';
import { Icon, Txt, tap, type IconName } from '../ui.tsx';

const TABS: { key: 'home' | 'practice' | 'progress'; href: '/' | '/practice' | '/progress'; icon: IconName }[] = [
  { key: 'home', href: '/', icon: 'home' },
  { key: 'practice', href: '/practice', icon: 'grid' },
  { key: 'progress', href: '/progress', icon: 'chart' },
];

let lastTab: number | undefined;
export function BottomNav({ active }: { active: 'home' | 'practice' | 'progress' }) {
  const { c } = useTheme();
  const index = TABS.findIndex(t => t.key === active);
  const reduce = useReducedMotion();
  const tabWidth = useSharedValue(0);
  const x = useSharedValue(reduce ? index : lastTab ?? index);
  useEffect(() => {
    lastTab = index;
    x.value = reduce ? index : withSpring(index, springs.smooth);
  }, [x, index, reduce]);
  const indicator = useAnimatedStyle(() => ({
    transform: [{ translateX: tabWidth.value * x.value }, {scaleX: 1 + 0.09 * Math.abs(Math.sin(x.value * Math.PI))}],
  }));
  return (
    <View accessibilityRole="tablist" onLayout={e => tabWidth.set(e.nativeEvent.layout.width/3)} style={{ flexDirection:'row', borderRadius:48, backgroundColor:c.hero, marginHorizontal:-10, ...depth(c,true) }}>
      <Animated.View pointerEvents="none" style={[{position:'absolute', top:5, bottom:5, width:'33.3333%', paddingHorizontal:5},indicator]}>
        <View style={{flex:1, borderRadius:38, backgroundColor:c.cta}} />
      </Animated.View>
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
            style={{ flex: 1, minHeight: 70, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <Icon name={t.icon} color={on ? c.onCta : c.onHeroSoft} />
            <Txt v="label" maxFontSizeMultiplier={1.3} style={{ textAlign:'center', letterSpacing:0 }} color={on ? c.onCta : c.onHeroSoft}>
              {S.tabs[t.key]}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
