import { router } from 'expo-router';
import { useEffect } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { FIRST_LESSON_ID } from '../content.ts';
import { SERIF } from '../fonts.ts';
import { S, APP_NAME } from '../strings.ts';
import { space, useTheme } from '../theme.ts';
import { Button, Icon, Row, Screen, Txt, VoiceArt } from '../ui.tsx';

function Rise({ time, at, children, swash = false }: { time: SharedValue<number>; at: number; children: React.ReactNode; swash?: boolean }) {
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => {
    const p = reduced ? time.value / 1300 : Math.min(1, Math.max(0, (time.value - at) / 355));
    const eased = 1 - (1-p) ** 3;
    return { opacity: eased, transform: [{ translateY: reduced || swash ? 0 : 14 * (1 - eased) }, { scaleX: swash && !reduced ? eased : 1 }] };
  });
  return <Animated.View style={[swash && { position: 'absolute', left: '46%', right: 0, bottom: 1, transformOrigin: 'left center' }, style]}>{children}</Animated.View>;
}

export default function Welcome() {
  const { c, dark } = useTheme();
  const { height, width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const clock = useSharedValue(0);
  const size = Math.min(52, width * 0.126);
  useEffect(() => {
    clock.value = withTiming(1300, { duration: reduce ? 150 : 1300, easing: t => { 'worklet'; return t; } });
  }, [clock, reduce]);
  return (
    <Screen footer={<>
      <Button title={S.welcome.start} icon={<Icon name="mic" color={c.onCta} />} onPress={() => router.replace({ pathname: '/round/[id]', params: { id: FIRST_LESSON_ID, first: '1' } })} />
      <Txt v="small" color={c.soft} style={{ textAlign:'center' }}>{S.welcome.time}</Txt>
    </>}>
      <View onTouchStart={() => {clock.set(1300);}} style={{ flexGrow: 1, justifyContent: 'space-evenly', gap: space.l, alignItems:'center' }}>
        <View accessible accessibilityRole="header" accessibilityLabel={APP_NAME} style={{ flexDirection:'row', alignItems:'center', gap:8 }}>
          <View style={{ width:40, height:38 }}>
            <Svg width={40} height={38} viewBox="0 0 40 38">
              <Path fill={dark ? c.cta : c.ink} d="M0 9Q0 1 8 1H32Q40 1 40 9V21Q40 29 32 29H20L10 36Q8 37 8 35V29Q0 29 0 21Z" />
            </Svg>
            <View style={{ position:'absolute', left:9.4, bottom:14.7, flexDirection:'row', alignItems:'flex-end', gap:3.7 }}>
              {[8.6,13.6,18.6].map((h,i) => <Rise key={h} time={clock} at={i*75}><View style={{width:4.6,height:h,borderRadius:3,backgroundColor:dark ? c.onCta : c.cta}} /></Rise>)}
            </View>
          </View>
          <Rise time={clock} at={145}><Txt v="title" style={{letterSpacing:-1.4, fontSize:24}}>{APP_NAME}</Txt></Rise>
        </View>
        <View accessible accessibilityRole="header" accessibilityLabel={S.promise} style={{alignItems:'center'}}>
          <Row gap={size*0.21} style={{flexWrap:'wrap',justifyContent:'center'}}>
            {S.welcome.lead.split(' ').map((word, i) => <Rise key={word} time={clock} at={320+i*72}>
              <Txt v="display" style={{fontSize:size,lineHeight:size*1.13,letterSpacing:-size*0.06}}>{word}</Txt>
            </Rise>)}
          </Row>
          <Rise time={clock} at={530}>
            <Rise time={clock} at={880} swash>
              <Svg width="100%" height={14} viewBox="0 0 128 15" preserveAspectRatio="none"><Path fill={c.swash} d="M0 13Q55 -7 122 5L128 9Q61 6 1 15Z"/></Svg>
            </Rise>
            <Txt v="display" style={{fontFamily:SERIF,fontSize:size*1.18,lineHeight:size*1.34,letterSpacing:-1.7,paddingHorizontal:8}}>{S.welcome.punch}</Txt>
          </Rise>
        </View>
        <Txt color={c.soft} style={{ textAlign:'center', maxWidth:410 }}>{S.welcome.body}</Txt>
        <Rise time={clock} at={410}><VoiceArt size={Math.min(width*0.83, height*0.37, 360)} /></Rise>
        <Row gap={space.s} style={{flexWrap:'wrap',justifyContent:'center'}}>
          {S.welcome.chips.map(chip => <Row key={chip} gap={4}><Icon name="check" size={16} color={c.accent} /><Txt v="small" color={c.soft}>{chip}</Txt></Row>)}
        </Row>
      </View>
    </Screen>
  );
}
