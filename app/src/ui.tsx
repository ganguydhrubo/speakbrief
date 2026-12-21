import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { S } from './strings.ts';
import { TOUCH, radius, space, type, useTheme } from './theme.ts';

type Variant = keyof typeof type;

// Headings stop growing sooner than body text, so the phone's large-text setting makes
// reading easier without pushing the main button off a small screen.
const GROW: Record<Variant, number> = { display: 1.25, title: 1.3, heading: 1.5, body: 2, strong: 2, small: 2, label: 1.6 };

export function Txt({ v = 'body', color, style, ...rest }: TextProps & { v?: Variant; color?: string }) {
  const { c } = useTheme();
  return <Text maxFontSizeMultiplier={GROW[v]} {...rest} style={[type[v], { color: color ?? c.ink }, style as StyleProp<TextStyle>]} />;
}

export function Label({ children, color }: { children: ReactNode; color?: string }) {
  const { c } = useTheme();
  return (
    <Txt v="label" color={color ?? c.soft} style={{ textTransform: 'uppercase' }}>
      {children}
    </Txt>
  );
}

export function tap(kind: 'light' | 'medium' | 'success' | 'select' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else if (kind === 'select') Haptics.selectionAsync().catch(() => {});
  else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'quiet' | 'ghost';
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const bg = kind === 'primary' ? c.accent : kind === 'quiet' ? c.sunk : 'transparent';
  const fg = kind === 'primary' ? c.onAccent : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        tap(kind === 'primary' ? 'medium' : 'light');
        onPress();
      }}
      style={({ pressed }) => [
        {
          minHeight: kind === 'ghost' ? TOUCH : 58,
          borderRadius: radius.pill,
          backgroundColor: bg,
          paddingHorizontal: space.xl,
          paddingVertical: space.m,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.s,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        style,
      ]}>
      {icon}
      <Txt v="strong" color={fg} style={{ textAlign: 'center', flexShrink: 1 }}>
        {title}
      </Txt>
    </Pressable>
  );
}

export function Card({ children, style, tone = 'card' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'card' | 'sunk' | 'hero' | 'accent' }) {
  const { c } = useTheme();
  const bg = tone === 'hero' ? c.hero : tone === 'sunk' ? c.sunk : tone === 'accent' ? c.accentSoft : c.card;
  return <View style={[{ backgroundColor: bg, borderRadius: radius.l, padding: space.xl, borderWidth: tone === 'card' ? 1 : 0, borderColor: c.line }, style]}>{children}</View>;
}

export function Pill({ text, tone = 'low' }: { text: string; tone?: 'low' | 'good' | 'mid' | 'accent' }) {
  const { c } = useTheme();
  const bg = { low: c.lowSoft, good: c.goodSoft, mid: c.midSoft, accent: c.accentSoft }[tone];
  const fg = { low: c.soft, good: c.good, mid: c.mid, accent: c.accent }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: space.m, paddingVertical: 5, alignSelf: 'flex-start' }}>
      <Txt v="label" color={fg}>
        {text}
      </Txt>
    </View>
  );
}

// A full screen: safe areas, a scrolling body and a footer that keeps the one main button
// under the thumb.
export function Screen({
  children,
  footer,
  header,
  scroll = true,
  pad = true,
}: {
  children: ReactNode;
  footer?: ReactNode;
  header?: ReactNode;
  scroll?: boolean;
  pad?: boolean;
}) {
  const { c } = useTheme();
  const body = { paddingHorizontal: pad ? space.xl : 0, paddingTop: space.m, paddingBottom: space.xl, gap: space.l };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground }} edges={['top', 'bottom', 'left', 'right']}>
      {/* Keeps the one main button above the keyboard when the learner types. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {header}
      {scroll ? (
        <ScrollView contentContainerStyle={[body, { flexGrow: 1 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[body, { flex: 1 }]}>{children}</View>
      )}
      {footer ? <View style={{ paddingHorizontal: space.xl, paddingTop: space.s, paddingBottom: space.m, gap: space.s }}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function TopBar({ title, onBack, right, close }: { title?: string; onBack?: () => void; right?: ReactNode; close?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: space.s }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={close ? S.a11y.close : S.a11y.back}
        onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
        hitSlop={8}
        style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={close ? 'close' : 'back'} color={c.ink} />
      </Pressable>
      <View style={{ flex: 1, paddingHorizontal: space.xs }}>
        {title ? (
          <Txt v="heading" numberOfLines={1}>
            {title}
          </Txt>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export type IconName = 'back' | 'close' | 'mic' | 'stop' | 'play' | 'check' | 'flame' | 'home' | 'grid' | 'chart' | 'gear' | 'share' | 'copy' | 'keyboard' | 'chevron' | 'arrowUp' | 'moon' | 'lock' | 'user' | 'link';

const PATHS: Record<IconName, string> = {
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M8.5 21h7',
  stop: '',
  play: 'M8 5.5v13l11-6.5z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  flame: 'M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.6 1 2.4 2 3 .2-3 0-6 1-9z',
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  chart: 'M5 20V11M12 20V4M19 20v-6',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12a7 7 0 0 0-.1-1.3l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2.2-1.3L14 3h-4l-.4 2.500a7 7 0 0 0-2.200 1.300l-2.300-1-2 3.400 2 1.500A7 7 0 0 0 5 12c0 .400 0 .900.100 1.300l-2 1.500 2 3.400 2.300-1c.600.600 1.400 1 2.200 1.300L10 21h4l.400-2.500c.800-.300 1.600-.700 2.200-1.300l2.300 1 2-3.400-2-1.500c.100-.400.100-.900.100-1.300z',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  keyboard: 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8',
  chevron: 'M9 5l7 7-7 7',
  arrowUp: 'M12 19V5M6 11l6-6 6 6',
  moon: 'M20 14a8 8 0 1 1-9-10 6.500 6.500 0 0 0 9 10z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0',
  link: 'M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1',
};

export function Icon({ name, color, size = 24, filled }: { name: IconName; color: string; size?: number; filled?: boolean }) {
  if (name === 'stop') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Rect x="6" y="6" width="12" height="12" rx="2.5" fill={color} />
      </Svg>
    );
  }
  const solid = filled || name === 'play' || name === 'flame';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={PATHS[name]} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill={solid ? color : 'none'} />
    </Svg>
  );
}

export function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 8 8">
      <Circle cx="4" cy="4" r="4" fill={color} />
    </Svg>
  );
}

export function Row({ children, style, gap = space.m }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}
