import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';
import Animated, { Easing, type SharedValue, useReducedMotion, useAnimatedProps, useAnimatedStyle, useSharedValue, cancelAnimation, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { MAX_TRANSCRIPT_CHARS, cleanForDisplay } from '../core.ts';
import { S, fill } from '../strings.ts';
import { useStore } from '../store.ts';
import { radius, space, type, useTheme } from '../theme.ts';
import { Button, Icon, Row, Txt, tap } from '../ui.tsx';
import { MAX_SECONDS, useSpeech } from '../useSpeech.ts';

function VoiceBar({ level, idle, i }: { level: SharedValue<number>; idle: SharedValue<number>; i: number }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => ({
    opacity: reduced ? 0.65 + 0.35 * level.value : 1,
    transform: [{ scaleY: reduced ? 0.42+i*0.22 : 0.26 + i*0.16 + (0.7-i*0.14) * Math.min(1, level.value * (1.6 - i*0.28)) + idle.value*0.045 }],
  }));
  return <Animated.View style={[{width:13,height:63,borderRadius:9,backgroundColor:c.cta, transformOrigin:'bottom center'}, style]} />;
}
const SIZE = 148;
const RING = 6;
const ARing = Animated.createAnimatedComponent(Circle);

// The speak step: one big microphone, a 90-second ring, the words as they arrive, and a way
// to type or edit instead. `onText` always receives what was really said or typed.
export function SpeakPanel({ value, onText, placeholder }: { value: string; onText: (t: string) => void; placeholder: string }) {
  const { c } = useTheme();
  const locale = useStore((s) => s.settings.locale);
  const speech = useSpeech(locale);
  // null follows the phone: typing opens by itself when the microphone cannot be used.
  const [typed, setTyping] = useState<boolean | null>(null);
  const typing = typed ?? (speech.problem === 'micDenied' || speech.problem === 'noRecogniser');
  const listening = speech.status !== 'idle';

  // What the recogniser hears flows up as the raw transcript.
  useEffect(() => {
    if (listening || speech.transcript) onText(speech.transcript);
    // Only the transcript drives this; onText is stable enough for a screen-level setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.transcript]);

  const pulse = useSharedValue(0);
  const idle = useSharedValue(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    pulse.value = withTiming(listening ? speech.level : 0, { duration: 140 });
  }, [speech.level, listening, pulse]);
  useEffect(() => {
    idle.value = listening || reduce || typing ? 0 : withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(idle);
  }, [listening, idle, reduce, typing]);

  const halo = useAnimatedStyle(() => ({
    transform: [{ scale: reduce ? 1 : 1 + 0.32 * pulse.value + 0.06 * idle.value }],
    opacity: listening ? 0.28 + 0.3 * pulse.value : 0.16 + 0.1 * idle.value,
  }));

  const r = (SIZE + 20 - RING) / 2;
  const round = 2 * Math.PI * r;
  const left = useSharedValue(1);
  useEffect(() => {
    left.value = withTiming(listening ? speech.secondsLeft / MAX_SECONDS : 1, { duration: 300, easing: Easing.linear });
  }, [speech.secondsLeft, listening, left]);
  const ring = useAnimatedProps(() => ({ strokeDashoffset: round * (1 - left.value) }));

  const toggle = () => {
    tap('medium');
    if (listening) speech.stop();
    else speech.start(value);
  };

  // Filler sounds are tidied in what is shown. What is sent for scoring is what was really said.
  const shown = useMemo(() => cleanForDisplay(value, locale), [value, locale]);
  const last = useMemo(() => listening ? shown.match(/\S+\s*$/)?.index : undefined, [shown, listening]);
  const problemText = speech.problem ? S.errors[speech.problem] : null;

  return (
    <View style={{ flex: 1, gap: space.l }}>
      <View style={{ minHeight: 120, flexGrow: 1, backgroundColor: c.card, borderRadius: radius.m, borderWidth: 1, borderColor: listening ? c.accent : c.line, padding: space.l }}>
        {typing && !listening ? (
          <TextInput
            value={value}
            onChangeText={(t) => {
              speech.reset(t);
              onText(t);
            }}
            placeholder={S.round.typeHere}
            placeholderTextColor={c.low}
            multiline
            autoFocus
            maxLength={MAX_TRANSCRIPT_CHARS}
            accessibilityLabel={S.round.typeHere}
            style={[type.body, { color: c.ink, flex: 1, textAlignVertical: 'top', padding: 0 }]}
          />
        ) : (
          <Txt color={shown ? c.ink : c.low} accessibilityLiveRegion="polite">
            {last === undefined ? shown || placeholder : <>{shown.slice(0,last)}<Txt v="strong" color={c.accent} style={{backgroundColor:c.accentSoft}}>{shown.slice(last)}</Txt></>}
          </Txt>
        )}
      </View>

      {problemText ? (
        <View accessibilityRole="alert" style={{ backgroundColor: c.midSoft, borderRadius: radius.s, padding: space.m, gap: space.s }}>
          <Txt v="small" color={c.ink}>
            {problemText}
          </Txt>
          {speech.problem === 'micDenied' ? <Button kind="ghost" title={S.errors.openSettings} onPress={() => Linking.openSettings()} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} /> : null}
        </View>
      ) : null}

      {!typing || listening ? (
        <View style={{ alignItems: 'center', gap: space.m }}>
          <View style={{ width: SIZE + 20, height: SIZE + 20, alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View style={[{ position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: c.cta }, halo]} />
            {listening ? (
              <Svg width={SIZE + 20} height={SIZE + 20} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
                <Circle cx={(SIZE + 20)/2} cy={(SIZE+20)/2} r={r} stroke={c.line} strokeWidth={RING} fill="none" />
                <ARing cx={(SIZE + 20) / 2} cy={(SIZE + 20) / 2} r={r} stroke={c.accent} strokeWidth={RING} strokeLinecap="round" fill="none" strokeDasharray={round} animatedProps={ring} />
              </Svg>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={listening ? S.a11y.micStop : S.a11y.mic}
              onPress={toggle}
              style={({ pressed }) => ({
                width: SIZE - 20,
                height: SIZE - 20,
                borderRadius: SIZE / 2,
                backgroundColor: c.hero,
                alignItems: 'center',
                justifyContent: 'center',
                transform: [{ scale: pressed && !reduce ? 0.97 : 1 }],
              })}>
              <View pointerEvents="none" style={{flexDirection:'row', gap:8, marginTop:-9}}>
                {[0,1,2].map(i => <VoiceBar key={i} level={pulse} idle={idle} i={i} />)}
              </View>
              <View style={{ marginTop:8 }}><Icon name={listening ? 'stop' : 'mic'} color={c.onHero} size={21} /></View>
            </Pressable>
          </View>
          <Txt v="strong" color={listening ? c.accent : c.ink} accessibilityLiveRegion="polite">
            {listening ? (speech.secondsLeft <= 15 ? fill(S.round.secondsLeft, { n: speech.secondsLeft }) : S.round.tapToStop) : value ? S.round.tapToAdd : S.round.tapToSpeak}
          </Txt>
        </View>
      ) : null}

      {!listening ? (
        <Row style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          {value ? (
            <Button
              kind="ghost"
              title={S.round.clear}
              onPress={() => {
                speech.reset('');
                onText('');
              }}
            />
          ) : null}
          <Button
            kind="ghost"
            title={typing ? S.round.useVoice : value ? S.round.edit : S.round.type}
            icon={<Icon name={typing ? 'mic' : 'keyboard'} color={c.ink} size={20} />}
            onPress={() => setTyping(!typing)}
          />
        </Row>
      ) : null}
    </View>
  );
}
