import { Redirect, useLocalSearchParams } from 'expo-router';
import { LessonRow } from '../../components/LessonRow.tsx';
import { LESSONS, TRACKS } from '../../content.ts';
import { MISSION_MODES, type MissionMode } from '../../core.ts';
import { bestFor, isLocked } from '../../progress.ts';
import { useNow, useStore } from '../../store.ts';
import { S } from '../../strings.ts';
import { useTheme } from '../../theme.ts';
import { Card, Emblem, Row, Screen, TopBar, Txt } from '../../ui.tsx';

// A list of lessons: one of the six tracks, or one of the four practice modes ("mode-fix").
export default function TrackScreen() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const attempts = useStore((s) => s.attempts);
  const account = useStore((s) => s.account);
  const paywall = useStore((s) => s.paywall);
  const now = useNow();
  const mode = id.startsWith('mode-') ? (id.slice(5) as MissionMode) : null;
  const track = TRACKS.find((t) => t.track.id === id);
  if (!track && !(mode && MISSION_MODES.includes(mode))) return <Redirect href="/" />;

  const list = mode ? LESSONS.filter((l) => l.mode === mode) : LESSONS.filter((l) => l.track === id);
  return (
    <Screen header={<TopBar title={mode ? S.modes[mode].name : track!.track.name} />}>
      <Card tone="hero">
        <Row>
          <Emblem index={mode ? MISSION_MODES.indexOf(mode) : TRACKS.indexOf(track!)} />
          <Txt color={c.onHero} style={{flex:1}}>{mode ? S.modes[mode].blurb : track!.track.blurb}</Txt>
        </Row>
      </Card>
      {list.map((l) => (
        <LessonRow key={l.id} lesson={l} best={bestFor(attempts, l.id)} showMode={!mode} locked={isLocked({ account, paywall }, l.level, now)} />
      ))}
    </Screen>
  );
}
