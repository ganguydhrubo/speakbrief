import { router } from 'expo-router';
import { useEffect } from 'react';
import Animated, { useSharedValue, useAnimatedProps, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { View } from 'react-native';
import { BottomNav } from '../components/BottomNav.tsx';
import { SkillBar } from '../components/Meter.tsx';
import { CONV_IDS, PART_IDS, levelFor } from '../core.ts';
import { dayOf, liveStreak, skillLevels } from '../progress.ts';
import { useStore } from '../store.ts';
import { S, SKILL_ASKS, SKILL_NAMES, fill } from '../strings.ts';
import { radius, space, useTheme } from '../theme.ts';
import { Button, Card, Icon, Label, Row, Screen, Txt } from '../ui.tsx';

export default function Progress() {
  const { c } = useTheme();
  const xp = useStore((s) => s.xp);
  const skills = useStore((s) => s.skills);
  const streak = useStore((s) => s.streak);
  const attempts = useStore(s => s.attempts);
  const rounds = attempts.length;
  const lv = levelFor(xp);
  const levels = skillLevels(skills);
  const live = liveStreak(streak, dayOf(new Date()));

  return (
    <Screen footer={<BottomNav active="progress" />}>
      <Txt v="title" accessibilityRole="header">
        {S.progress.title}
      </Txt>
      <Card tone="hero" style={{ gap: space.m }}>
        <Txt v="display" color={c.onHero}>
          {fill(S.progress.level, { n: lv.level })}
        </Txt>
        <View style={{ height: 10, borderRadius: 5, backgroundColor: c.shadow, overflow: 'hidden' }}>
          <View style={{ height: 10, borderRadius: 5, width: `${(lv.into / lv.span) * 100}%`, backgroundColor: c.cta }} />
        </View>
        <Txt color={c.onHeroSoft}>{fill(S.progress.toNext, { n: lv.span - lv.into, next: lv.level + 1 })}</Txt>
      </Card>
      <Row gap={space.m} style={{ alignItems: 'stretch' }}>
        <Stat n={live.count} label={S.progress.streak} />
        <Stat n={rounds} label={S.progress.rounds} />
        <Stat n={streak.rests} label={S.progress.rests} />
      </Row>
      <Txt v="small" color={c.soft}>
        {S.progress.restsBody}
      </Txt>

      {rounds > 0 ? <History data={attempts.slice(-12)} /> : null}
      <Label>{S.progress.parts}</Label>
      <Card style={{ gap: space.l }}>
        {levels
          .filter((l) => (PART_IDS as readonly string[]).includes(l.skill))
          .map((l) => (
            <SkillBar key={l.skill} name={SKILL_NAMES[l.skill]} hint={SKILL_ASKS[l.skill]} level={l.level} tries={l.tries} />
          ))}
      </Card>
      <Label>{S.progress.conversation}</Label>
      <Card style={{ gap: space.l }}>
        {levels
          .filter((l) => (CONV_IDS as readonly string[]).includes(l.skill))
          .map((l) => (
            <SkillBar key={l.skill} name={SKILL_NAMES[l.skill]} hint={SKILL_ASKS[l.skill]} level={l.level} tries={l.tries} />
          ))}
      </Card>
      <Button kind="quiet" title={S.progress.settings} icon={<Icon name="gear" color={c.ink} size={20} />} onPress={() => router.push('/settings')} />
    </Screen>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  const { c } = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${n}`} style={{ flex: 1, backgroundColor: c.sunk, borderRadius: radius.m, padding: space.m, gap: 2 }}>
      <Txt v="title" maxFontSizeMultiplier={1.2}>
        {n}
      </Txt>
      <Txt v="small" color={c.soft}>
        {label}
      </Txt>
    </View>
  );
}

const Trace = Animated.createAnimatedComponent(Path);
function History({data}: {data: {day:string; best:number}[]}) {
  const { c } = useTheme();
  const draw = useSharedValue(0);
  useEffect(() => {draw.value = withTiming(1, {duration:520});},[draw]);
  const points = data.map((a,i) => ({ x: data.length === 1 ? 150 : 7 + 286*i/(data.length-1), y: 94 - a.best*0.86 }));
  const length = points.slice(1).reduce((sum,p,i) => sum + Math.hypot(p.x-points[i].x,p.y-points[i].y),0);
  const line = useAnimatedProps(() => ({strokeDashoffset: length*(1-draw.value)}));
  const latest = data[data.length-1];
  return (
    <Card style={{gap:space.s}}>
      <Row style={{justifyContent:'space-between',flexWrap:'wrap'}}><Label>{S.progress.history}</Label><Txt v="heading">{latest.best} / 100</Txt></Row>
      <View accessible accessibilityRole="image" accessibilityLabel={data.map(a => a.day + ', ' + a.best + ' / 100').join('. ')}>
        <Svg width="100%" height={108} viewBox="0 0 300 102">
          {[8,51,94].map(y => <Path key={y} d={`M7 ${y}H293`} stroke={c.line} strokeDasharray="4 4" />)}
          {length > 0 && <Trace d={points.map((p,i) => (i ? 'L' : 'M')+p.x+' '+p.y).join(' ')} stroke={c.accent} strokeWidth={3} strokeLinejoin="round" fill="none" strokeDasharray={[length,length]} animatedProps={line} />}
          {points.map((p,i) => <Circle key={i} cx={p.x} cy={p.y} r={i === points.length-1 ? 5 : 3} stroke={c.ink} strokeWidth={1.5} fill={i === points.length-1 ? c.cta : c.card} />)}
        </Svg>
      </View>
      <Row style={{justifyContent:'space-between',flexWrap:'wrap'}}>
        <Txt v="small" color={c.soft}>{data[0].day}</Txt>
        {data[0].day !== latest.day && <Txt v="small" color={c.soft}>{latest.day}</Txt>}
      </Row>
    </Card>
  );
}
