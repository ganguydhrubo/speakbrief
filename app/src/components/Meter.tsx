import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import type { SkillScore } from '../core.ts';
import { S, SKILL_NAMES, fill } from '../strings.ts';
import { radius, space, useTheme } from '../theme.ts';
import { Txt, tap } from '../ui.tsx';

function toneOf(score: number): 'low' | 'mid' | 'good' {
  return score >= 2 ? 'good' : score === 1 ? 'mid' : 'low';
}

// One part of the brief: its name and three cells that fill as the score rises. The count of
// filled cells carries the meaning, so it reads without colour.
function PartTile({ s, index, was }: { s: SkillScore; index: number; was?: number }) {
  const { c } = useTheme();
  const tone = toneOf(s.score);
  const fg = { low: c.low, mid: c.mid, good: c.good }[tone];
  const bg = { low: c.lowSoft, mid: c.midSoft, good: c.goodSoft }[tone];
  return (
    <View
      accessible
      accessibilityLabel={fill(S.a11y.meter, { name: SKILL_NAMES[s.skill], score: s.score })}
      style={{ flexBasis: '23%', flexGrow: 1, backgroundColor: bg, borderRadius: radius.s, paddingVertical: space.s, paddingHorizontal: space.s, gap: 6 }}>
      <Txt v="label" color={fg} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ letterSpacing: 0 }}>
        {SKILL_NAMES[s.skill]}
      </Txt>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {[1, 2, 3].map((n) => (
          <Cell key={n} on={s.score >= n} wasOn={(was ?? 0) >= n} color={fg} off={c.line} delay={index * 70 + n * 90} />
        ))}
      </View>
    </View>
  );
}

function Cell({ on, wasOn, color, off, delay }: { on: boolean; wasOn: boolean; color: string; off: string; delay: number }) {
  const p = useSharedValue(wasOn && on ? 1 : 0);
  useEffect(() => {
    p.value = withDelay(delay, withTiming(on ? 1 : 0, { duration: 260, easing: Easing.out(Easing.cubic) }));
  }, [on, delay, p]);
  const style = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scaleX: 0.4 + 0.6 * p.value }] }));
  return (
    <View style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: off, overflow: 'hidden' }}>
      <Animated.View style={[{ flex: 1, borderRadius: 4, backgroundColor: color }, style]} />
    </View>
  );
}

export function PartsMeter({ scores, was }: { scores: SkillScore[]; was?: SkillScore[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {scores.map((s, i) => (
        <PartTile key={s.skill} s={s} index={i} was={was?.find((w) => w.skill === s.skill)?.score} />
      ))}
    </View>
  );
}

const ARing = Animated.createAnimatedComponent(Circle);

// The brief score as a ring that sweeps to its value while the number counts up.
export function ScoreDial({ score, from = 0, size = 132, label, muted }: { score: number; from?: number; size?: number; label?: string; muted?: boolean }) {
  const { c } = useTheme();
  const stroke = Math.max(8, size * 0.085);
  const r = (size - stroke) / 2;
  const round = 2 * Math.PI * r;
  const p = useSharedValue(from / 100);
  const [shown, setShown] = useState(from);

  useEffect(() => {
    p.value = withTiming(score / 100, { duration: 900, easing: Easing.out(Easing.cubic) });
    const start = Date.now();
    const begin = shown;
    const timer = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / 900);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(begin + (score - begin) * eased));
      if (t === 1) {
        clearInterval(timer);
        if (score > from) tap('success');
      }
    }, 32);
    return () => clearInterval(timer);
    // The dial animates when the score changes, not when the count on screen does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score]);

  const ring = useAnimatedProps(() => ({ strokeDashoffset: round * (1 - p.value) }));
  const color = muted ? c.before : score >= 67 ? c.good : score >= 34 ? c.mid : c.low;

  return (
    <View accessible accessibilityLabel={fill(S.a11y.score, { n: score })} style={{ alignItems: 'center', gap: space.xs }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.line} strokeWidth={stroke} fill="none" />
          <ARing cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} strokeLinecap="round" fill="none" strokeDasharray={round} animatedProps={ring} />
        </Svg>
        <Txt v="display" maxFontSizeMultiplier={1} style={{ fontSize: size * 0.34, lineHeight: size * 0.4 }}>
          {shown}
        </Txt>
      </View>
      {label ? (
        <Txt v="label" color={c.soft}>
          {label}
        </Txt>
      ) : null}
    </View>
  );
}

// A thin level bar for one skill on the Progress screen.
export function SkillBar({ name, hint, level, tries }: { name: string; hint: string; level: number | null; tries: number }) {
  const { c } = useTheme();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(level ?? 0, { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [level, p]);
  const bar = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, p.value)) * 100}%` }));
  const color = level === null ? c.low : level >= 0.67 ? c.good : level >= 0.34 ? c.mid : c.low;
  return (
    <View accessible accessibilityLabel={`${name}. ${level === null ? S.progress.none : `${Math.round(level * 100)} percent`}`} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.s }}>
        <Txt v="strong" style={{ flexShrink: 1 }}>
          {name}
        </Txt>
        <Txt v="small" color={c.soft}>
          {level === null ? S.progress.none : `${Math.round(level * 100)}`}
        </Txt>
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: c.sunk, overflow: 'hidden' }}>
        <Animated.View style={[{ height: 10, borderRadius: 5, backgroundColor: color }, bar]} />
      </View>
      <Txt v="small" color={c.soft}>
        {hint}
      </Txt>
    </View>
  );
}
