import { Redirect, router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { BottomNav } from '../components/BottomNav.tsx';
import { ScoreDial } from '../components/Meter.tsx';
import { LESSONS, TRACKS, lesson } from '../content.ts';
import { dayOf, isLocked, liveStreak, pickDrill, weekScore } from '../progress.ts';
import { useNow, useStore } from '../store.ts';
import { S, fill } from '../strings.ts';
import { TOUCH, radius, space, useTheme } from '../theme.ts';
import { Button, Card, Icon, Label, Wordmark, VoiceArt, Emblem, Pill, Row, Screen, Txt, tap } from '../ui.tsx';

export default function Home() {
  const { c } = useTheme();
  const firstRunDone = useStore((s) => s.firstRunDone);
  const attempts = useStore((s) => s.attempts);
  const streak = useStore((s) => s.streak);
  const ai = useStore((s) => s.ai);
  const account = useStore((s) => s.account);
  const paywall = useStore((s) => s.paywall);
  const now = useNow();

  if (!firstRunDone) return <Redirect href="/welcome" />;

  const today = dayOf(new Date());
  const live = liveStreak(streak, today);
  // The drill is always a lesson this learner can open.
  const open = LESSONS.filter((l) => !isLocked({ account, paywall }, l.level, now));
  const drill = lesson(pickDrill(open, attempts, today)) ?? LESSONS[0];
  const doneToday = attempts.some((a) => a.day === today);
  const week = weekScore(attempts, today);
  const done = new Set(attempts.map((a) => a.missionId));

  return (
    <Screen footer={<BottomNav active="home" />}>
      <Row style={{ justifyContent: 'space-between', flexWrap:'wrap' }}>
        <Wordmark size={19} />
        <Row gap={space.xs}>
          <View
            accessible
            accessibilityLabel={fill(S.a11y.streak, { n: live.count })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: live.count > 0 ? c.accentSoft : c.sunk, borderRadius: radius.pill, paddingHorizontal: space.m, minHeight: 36 }}>
            <Icon name="flame" color={live.count > 0 ? c.accent : c.low} size={18} />
            <Txt v="strong" maxFontSizeMultiplier={1.3} color={live.count > 0 ? c.accent : c.soft}>
              {live.count}
            </Txt>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={S.account.title} onPress={() => router.push('/account')} style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="user" color={c.ink} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={S.settings.title} onPress={() => router.push('/settings')} style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="gear" color={c.ink} />
          </Pressable>
        </Row>
      </Row>

      <Label>{S.home.hello}</Label>
      <Animated.View entering={FadeInDown.duration(360)}>
        <Card tone="hero" style={{ gap: space.m }}>
          <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }} gap={space.s}>
            <Label color={c.onHeroSoft}>{doneToday ? S.home.drillDone : S.home.drill}</Label>
            <Txt v="label" color={c.onHeroSoft}>
              {S.tracks[drill.track]}
            </Txt>
          </Row>
          <Row style={{ flexWrap: 'wrap' }}>
            <Txt v="title" color={c.onHero} style={{ flex:1, minWidth: 122 }}>{drill.title}</Txt>
            <VoiceArt hero size={100} />
          </Row>
          <Txt color={c.onHeroSoft} numberOfLines={3}>
            {drill.situation}
          </Txt>
          <Button
            title={doneToday ? S.home.again : S.home.start}
            icon={<Icon name="mic" color={c.onCta} />}
            onPress={() => router.push({ pathname: '/round/[id]', params: { id: drill.id } })}
            style={{ marginTop: space.s }}
          />
        </Card>
      </Animated.View>

      <Txt v="small" color={live.atRisk ? c.mid : c.soft}>
        {live.atRisk ? S.home.streakRisk : live.safe ? S.home.streakSafe : live.count > 0 ? fill(S.home.streak, { n: live.count }) : S.home.streakNone}
        {'  ·  '}
        {ai ? fill(S.home.ownAi, { name: ai.name }) : S.home.phoneCoach}
      </Txt>

      <Card>
        <Row gap={space.l}>
          {week.score !== null ? <ScoreDial score={week.score} size={84} /> : null}
          <View style={{ flex: 1, gap: 2 }}>
            <Label>{S.home.week}</Label>
            <Txt color={c.soft}>{week.score !== null ? (week.rounds === 1 ? S.home.weekRound : fill(S.home.weekRounds, { n: week.rounds })) : S.home.weekNone}</Txt>
          </View>
        </Row>
      </Card>

      <Label>{S.home.tracks}</Label>
      {TRACKS.map((t, index) => {
        const n = t.missions.filter((m) => done.has(m.id)).length;
        return (
          <Pressable
            key={t.track.id}
            accessibilityRole="button"
            accessibilityLabel={`${t.track.name}. ${fill(S.home.lessons, { done: n, total: t.missions.length })}`}
            onPress={() => {
              tap();
              router.push({ pathname: '/track/[id]', params: { id: t.track.id } });
            }}
            style={({ pressed }) => ({ backgroundColor: c.card, borderRadius: radius.m, borderWidth: 1, borderColor: c.line, padding: space.l, gap: space.s, opacity: pressed ? 0.85 : 1 })}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Emblem index={index} />
              <Txt v="heading" style={{ flex: 1 }}>
                {t.track.name}
              </Txt>
              {n === t.missions.length ? <Pill text={'✓'} tone="good" /> : <Icon name="chevron" color={c.soft} size={20} />}
            </Row>
            <Txt v="small" color={c.soft}>
              {t.track.blurb}
            </Txt>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: c.sunk, overflow: 'hidden' }}>
              <View style={{ height: 6, borderRadius: 3, width: `${(n / t.missions.length) * 100}%`, backgroundColor: c.accent }} />
            </View>
            <Txt v="small" color={c.soft}>
              {fill(S.home.lessons, { done: n, total: t.missions.length })}
            </Txt>
          </Pressable>
        );
      })}
    </Screen>
  );
}
