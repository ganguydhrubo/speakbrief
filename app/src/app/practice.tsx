import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { BottomNav } from '../components/BottomNav.tsx';
import { LESSONS } from '../content.ts';
import { MISSION_MODES } from '../core.ts';
import { S, fill } from '../strings.ts';
import { radius, space, useTheme } from '../theme.ts';
import { Emblem, Button, Card, Icon, Label, Row, Screen, Txt, tap } from '../ui.tsx';

export default function Practice() {
  const { c } = useTheme();
  return (
    <Screen footer={<BottomNav active="practice" />}>
      <Txt v="title" accessibilityRole="header">
        {S.practice.title}
      </Txt>
      <Card tone="hero" style={{ gap: space.m }}>
        <Txt v="title" color={c.onHero}>
          {S.practice.freeTitle}
        </Txt>
        <Txt color={c.onHeroSoft}>{S.practice.freeBody}</Txt>
        <Button title={S.practice.freeStart} icon={<Icon name="mic" color={c.onCta} />} onPress={() => router.push('/free')} />
      </Card>
      <Label>{S.practice.modesTitle}</Label>
      {MISSION_MODES.map((m, index) => (
        <Pressable
          key={m}
          accessibilityRole="button"
          accessibilityLabel={`${S.modes[m].name}. ${S.modes[m].blurb}`}
          onPress={() => {
            tap();
            router.push({ pathname: '/track/[id]', params: { id: `mode-${m}` } });
          }}
          style={({ pressed }) => ({ backgroundColor: c.card, borderRadius: radius.m, borderWidth: 1, borderColor: c.line, padding: space.l, opacity: pressed ? 0.85 : 1 })}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Emblem index={index} />
            <Txt v="heading" style={{ flex: 1 }}>
              {S.modes[m].name}
            </Txt>
            <Icon name="chevron" color={c.soft} size={20} />
          </Row>
          <Txt color={c.soft} style={{ marginTop: 2 }}>
            {S.modes[m].blurb}
          </Txt>
          <Txt v="small" color={c.soft} style={{ marginTop: space.s }}>
            {fill(S.practice.count, { n: LESSONS.filter((l) => l.mode === m).length })}
          </Txt>
        </Pressable>
      ))}
    </Screen>
  );
}
