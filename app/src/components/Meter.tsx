import { useEffect } from 'react';
import { TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, type SharedValue, withTiming, withSpring, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import type { SkillScore } from '../core.ts';
import { S, SKILL_NAMES, fill } from '../strings.ts';
import { radius, space, springs, useTheme } from '../theme.ts';
import { Txt, tap } from '../ui.tsx';

function toneOf(score: number): 'low' | 'mid' | 'good' {
  return score >= 2 ? 'good' : score === 1 ? 'mid' : 'low';
}

// One part of the brief: its name and three cells that fill as the score rises. The count of
// filled cells carries the meaning, so it reads without colour.
function PartTile({ s, index, was, time }: { s: SkillScore; index: number; was?: number; time: SharedValue<number> }) {
  const { c } = useTheme();
  const tone = toneOf(s.score);
  const empty = s.score === 0;
  const pulse = useAnimatedStyle(() => {
    const phase = Math.min(1, Math.max(0, (time.value - index * 40) / 250));
    return {opacity: empty ? 1 - 0.35 * Math.sin(phase * Math.PI) : 0.65 + 0.35 * phase};
  });
  const fg = { low: c.low, mid: c.mid, good: c.good }[tone];
  const bg = { low: c.lowSoft, mid: c.midSoft, good: c.goodSoft }[tone];
  return (
    <Animated.View
      accessible
      accessibilityLabel={fill(S.a11y.meter, { name: SKILL_NAMES[s.skill], score: s.score })}
      style={[{ flexBasis: '23%', minWidth: 74, flexGrow: 1, backgroundColor: s.score ? bg : c.ground, borderRadius: radius.s, borderWidth: 1, borderColor: s.score ? bg : c.line, paddingVertical: space.s, paddingHorizontal: space.s, gap: 6 }, pulse]}>
      <Txt v="label" color={fg} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ letterSpacing: 0 }}>
        {SKILL_NAMES[s.skill]}
      </Txt>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {[1, 2, 3].map((n) => (
          <Cell key={n} on={s.score >= n} wasOn={(was ?? 0) >= n} color={fg} off={c.line} delay={index * 40 + n * 25} time={time} />
        ))}
      </View>
    </Animated.View>
  );
}

function Cell({ on, wasOn, color, off, delay, time }: { on: boolean; wasOn: boolean; color: string; off: string; delay: number; time: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const step = Math.min(1, Math.max(0, (time.value - delay)/190));
    const p = on === wasOn ? Number(on) : on ? 1 - (1-step)**3 : 1-step;
    return {opacity:p, transform:[{scaleX: 0.35 + p*0.65}]};
  });
  return (
    <View style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: off, overflow: 'hidden' }}>
      {on !== wasOn ? (
        <Animated.View style={[{ flex:1, borderRadius:4, backgroundColor:color, transformOrigin:'left center' },style]} />
      ) : on ? <View style={{flex:1, borderRadius:4, backgroundColor:color}} /> : null}
    </View>
  );
}

export function PartsMeter({ scores, was }: { scores: SkillScore[]; was?: SkillScore[] }) {
  // One clock drives all eight tiles, including their delayed fills and empty-state pulse.
  const reduced = useReducedMotion();
  const time = useSharedValue(reduced ? 560 : 0);
  const snapshot = scores.map(s => s.skill + ':' + s.score).join('|');
  useEffect(() => {
    time.value = reduced ? 560 : 0;
    if (!reduced) time.value = withTiming(560, { duration:560, easing:Easing.linear });
  }, [time, snapshot, reduced]);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {scores.map((s, i) => (
        <PartTile time={time} key={s.skill} s={s} index={i} was={was?.find((w) => w.skill === s.skill)?.score} />
      ))}
    </View>
  );
}

const Count = Animated.createAnimatedComponent(TextInput);
const ARing = Animated.createAnimatedComponent(Circle);

// The brief score as a ring that sweeps to its value while the number counts up.
export function ScoreDial({ score, from = 0, size = 132, label, muted }: { score: number; from?: number; size?: number; label?: string; muted?: boolean }) {
  const { c } = useTheme();
  const stroke = Math.max(8, size * 0.085);
  const r = (size - stroke) / 2;
  const round = 2 * Math.PI * r;
  const p = useSharedValue(from / 100);
  const reduce = useReducedMotion();
  useEffect(() => {
    p.value = reduce ? score/100 : withSpring(score/100, { ...springs.bouncy, overshootClamping: true });
    if (score <= from || muted) return;
    const tick = setTimeout(() => tap('select'), reduce ? 0 : 390);
    return () => clearTimeout(tick);
  }, [score, from, p, reduce, muted]);
  const count = useAnimatedProps(() => {
    const text = String(Math.round(p.value * 100));
    return { text, defaultValue: text };
  });
  const ring = useAnimatedProps(() => ({ strokeDashoffset: round * (1 - p.value) }));
  const color = muted ? c.before : score >= 67 ? c.good : score >= 34 ? c.mid : c.low;

  return (
    <View accessible accessibilityLabel={fill(S.a11y.score, { n: score })} style={{ alignItems: 'center', gap: space.xs }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.line} strokeWidth={stroke} fill="none" />
          <ARing cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} strokeLinecap="round" fill="none" strokeDasharray={round} animatedProps={ring} />
        </Svg>
        <Count animatedProps={count} editable={false} pointerEvents="none" accessible={false}
          importantForAccessibility="no" maxFontSizeMultiplier={1} underlineColorAndroid="transparent"
          style={{ color:c.ink, padding:0, width:size*0.85, textAlign:'center', fontFamily:'Inter_700Bold', fontVariant:['tabular-nums'], letterSpacing:-size*0.015, fontSize:size*0.32, lineHeight:size*0.4 }} />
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
    p.value = withTiming(level ?? 0, { duration: 490, easing: Easing.out(Easing.cubic) });
  }, [level, p]);
  const bar = useAnimatedStyle(() => ({ transform:[{scaleX:Math.max(0,Math.min(1,p.value))}] }));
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
        <Animated.View style={[{ height: 10, transformOrigin:'left center', borderRadius: 5, backgroundColor: color }, bar]} />
      </View>
      <Txt v="small" color={c.soft}>
        {hint}
      </Txt>
    </View>
  );
}
