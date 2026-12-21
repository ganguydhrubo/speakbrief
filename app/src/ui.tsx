import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { memo, useState, type ReactNode } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, useReducedMotion, withSpring, useAnimatedScrollHandler } from 'react-native-reanimated';
import { Image, TextInput, type TextInputProps, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Stop, Rect } from 'react-native-svg';
import { interFor } from './fonts.ts';
import { APP_NAME, S } from './strings.ts';
import { TOUCH, radius, space, type, useTheme, springs, depth } from './theme.ts';

type Variant = keyof typeof type;

// Headings stop growing sooner than body text, so the phone's large-text setting makes
// reading easier without pushing the main button off a small screen.
const GROW: Record<Variant, number> = { display: 1.25, title: 1.3, heading: 1.5, body: 2, strong: 2, small: 2, label: 1.6 };

export function Txt({ v = 'body', color, style, ...rest }: TextProps & { v?: Variant; color?: string }) {
  const { c } = useTheme();
  // Each Inter weight is its own font file, so the weight asked for picks the family and the
  // weight itself is cleared: Android would otherwise thicken the letters a second time.
  const flat = StyleSheet.flatten([type[v], style as StyleProp<TextStyle>]) as TextStyle;
  const own = flat.fontFamily && !flat.fontFamily.startsWith('Inter_');
  const face: TextStyle = { fontFamily: own ? flat.fontFamily : interFor(flat.fontWeight, flat.fontStyle === 'italic'), fontWeight: 'normal', fontStyle: 'normal' };
  return <Text maxFontSizeMultiplier={GROW[v]} {...rest} style={[type[v], { color: color ?? c.ink }, style as StyleProp<TextStyle>, face]} />;
}

// The brand mark from the website: a speech bubble holding three rising bars.
export function Mark({ size = 32, bubble, bars }: { size?: number; bubble?: string; bars?: string }) {
  const { c, dark } = useTheme();
  return (
    <Svg width={size} height={(size * 38) / 40} viewBox="0 0 40 38" accessibilityElementsHidden importantForAccessibility="no">
      <Path fill={bubble ?? (dark ? c.cta : c.ink)} d="M0 9Q0 1 8 1H32Q40 1 40 9V21Q40 29 32 29H20L10 36Q8 37 8 35V29Q0 29 0 21Z" />
      <Path stroke={bars ?? (dark ? c.onCta : c.cta)} strokeWidth={4.6} strokeLinecap="round" d="M11.7 17v4m8.3-9v9m8.3-14v14" />
    </Svg>
  );
}

export function Wordmark({ size = 24 }: { size?: number }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={APP_NAME} style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.4 }}>
      <Mark size={size * 1.45} />
      <Txt v="title" maxFontSizeMultiplier={1.2} style={{ fontSize: size, lineHeight: size * 1.25, letterSpacing: -size * 0.058 }}>
        {APP_NAME}
      </Txt>
    </View>
  );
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

const Touch = Animated.createAnimatedComponent(Pressable);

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
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const press = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const bg = kind === 'primary' ? c.cta : kind === 'quiet' ? c.sunk : 'transparent';
  const fg = kind === 'primary' ? c.onCta : c.ink;
  return (
    <Touch
      onPressIn={() => { if (!reduce) scale.set(withSpring(0.97, springs.snappy)); }}
      onPressOut={() => { scale.set(withSpring(1, springs.snappy)); }}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        tap(kind === 'primary' ? 'medium' : 'light');
        onPress();
      }}
      style={[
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
          opacity: disabled ? 0.6 : 1,
          ...(kind === 'primary' ? depth(c) : {}),
        },
        style, press,
      ]}>
      {icon}
      <Txt v="strong" color={fg} style={{ textAlign: 'center', flexShrink: 1 }}>
        {title}
      </Txt>
    </Touch>
  );
}

export function Card({ children, style, tone = 'card' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'card' | 'sunk' | 'hero' | 'accent' }) {
  const { c } = useTheme();
  const bg = tone === 'hero' ? c.hero : tone === 'sunk' ? c.sunk : tone === 'accent' ? c.accentSoft : c.card;
  return <View style={[tone === 'sunk' ? null : depth(c, tone === 'hero'), { backgroundColor: bg, borderRadius: radius.l, padding: space.xl, borderWidth: tone === 'card' ? 1 : 0, borderColor: c.line }, style]}>{children}</View>;
}

export function Pill({ text, tone = 'low' }: { text: string; tone?: 'low' | 'good' | 'mid' | 'accent' }) {
  const { c } = useTheme();
  const bg = { low: c.lowSoft, good: c.goodSoft, mid: c.midSoft, accent: c.accentSoft }[tone];
  const fg = { low: c.soft, good: c.good, mid: c.mid, accent: c.accent }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: space.m, paddingVertical: 5, alignSelf: 'flex-start' }}>
      <Txt v="label" color={fg} style={{ letterSpacing: 0.2 }}>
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
  const reduce = useReducedMotion();
  const offset = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(e => { offset.value = Math.max(0, Math.min(1, e.contentOffset.y / 72)); });
  const title = useAnimatedStyle(() => ({ transform: [{scale: reduce ? 1 : 1 - offset.value * 0.035}] }));
  const body = { paddingHorizontal: pad ? space.xl : 0, paddingTop: space.m, paddingBottom: space.xl, gap: space.l };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground }} edges={['top', 'bottom', 'left', 'right']}>
      {/* Keeps the one main button above the keyboard when the learner types. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {header ? <Animated.View style={title}>{header}</Animated.View> : null}
      {scroll ? (
        <Animated.ScrollView onScroll={header ? onScroll : undefined} scrollEventThrottle={16} contentContainerStyle={[body, { flexGrow: 1 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </Animated.ScrollView>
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
        <View style={{ width: 36, height: 36, borderRadius: 18, borderColor: c.ink, borderWidth: 1.4, alignItems: 'center', justifyContent: 'center' }}><Icon size={20} name={close ? 'close' : 'back'} color={c.ink} /></View>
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

// Android decodes the bundled source at display size. Keep geometry and the source ID
// outside React so Home and Welcome share the resource and constant wire paths.
const voiceArt = require('../assets/images/voice.webp');
const wirePaths = Array.from({length:16}, (_,i) =>
  `M0 ${165 - i*3} C85 ${10 + i*7} 217 ${281 - i*5} 360 ${32 + i*4}`);
export const VoiceArt = memo(function VoiceArt({ size, hero = false }: { size: number; hero?: boolean }) {
  const { c, dark } = useTheme();
  const h = size * 0.77;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: h, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size * 1.35} height={h * 1.16} viewBox="0 0 360 232" style={{ position: 'absolute' }}>
        <Defs>
          <RadialGradient id="aura" cx="50%" cy="48%" rx="51%" ry="52%">
            <Stop offset="0" stopColor={c.glow} stopOpacity={hero || dark ? 0.34 : 0.68} />
            <Stop offset="1" stopColor={c.glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="360" height="232" fill="url(#aura)" />
        {Array.from({ length: hero ? 6 : 16 }, (_, i) =>
          <Path key={i} d={wirePaths[i]}
            fill="none" stroke={c.cta} strokeOpacity={0.21 + i * 0.012} strokeWidth={0.8} />)}
        <Path d="M53 32 Q54 47 68 48 Q54 49 53 64 Q52 49 38 48 Q52 47 53 32Z" fill={hero ? c.onHero : c.ink} />
        <Path d="M37 57 Q38 65 46 66 Q38 67 37 75 Q36 67 28 66 Q36 65 37 57Z" fill={c.cta} />
      </Svg>
      <Image resizeMethod="resize" source={voiceArt} resizeMode="contain" fadeDuration={0} style={{ width: size, height: h }} />
    </View>
  );
});

export function Field({ style, onFocus, onBlur, digits, ...props }: TextInputProps & { digits?: boolean }) {
  const { c } = useTheme();
  const [focus, setFocus] = useState(false);
  const value = props.value ?? '';
  const input = <TextInput {...props} onFocus={e => { setFocus(true); onFocus?.(e); }}
    onBlur={e => { setFocus(false); onBlur?.(e); }} selectionColor={c.accent}
    style={digits ? [StyleSheet.absoluteFill, { opacity: 0.01 }] : [style, { minHeight: 56, borderWidth: 1.5, borderRadius: radius.m, borderColor: focus ? c.accent : c.line, backgroundColor: focus ? c.card : c.sunk }]} />;
  if (!digits) return input;
  return (
    <View>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection:'row', gap: 5 }}>
        {Array.from({ length: 6 }, (_, i) =>
          <View key={i} style={{ flex: 1, minHeight: 56, borderRadius: radius.s, borderWidth: 1.5, justifyContent: 'center', alignItems: 'center',
            backgroundColor: value[i] ? c.accentSoft : c.sunk, borderColor: focus && Math.min(5,value.length) === i ? c.accent : c.line }}>
            <Txt v="heading" maxFontSizeMultiplier={1.2}>{value[i] ?? ''}</Txt>
          </View>)}
      </View>
      {input}
    </View>
  );
}

const emblems = [
  'M5 17V9m5 11V4m5 12V8m5 6v-4',
  'M3 13h5l3-8 4 14 3-7h3',
  'M4 5h9m-9 7h16M4 19h12',
  'M5 18 18 5M8 5h10v10M5 9v9h9',
  'm3 12 6 6L21 5M3 6h5m8 13h5',
  'M3 5h12v10H9l-4 3v-3H3ZM18 9h3v11l-4-2h-5',
];
export function Emblem({ index }: { index: number }) {
  const { c } = useTheme();
  return <View style={{ width: 42, height: 42, alignItems:'center', justifyContent:'center', borderRadius: 15, backgroundColor:c.accentSoft }}>
    <Svg width={25} height={25} viewBox="0 0 24 24"><Path d={emblems[index % emblems.length]} stroke={c.accent} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
  </View>;
}
