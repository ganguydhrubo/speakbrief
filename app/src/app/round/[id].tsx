import { Redirect, useLocalSearchParams } from 'expo-router';
import { lesson } from '../../content.ts';
import { isLocked } from '../../progress.ts';
import { Round } from '../../round/Round.tsx';
import { getState, useNow } from '../../store.ts';

export default function RoundScreen() {
  const { id, first } = useLocalSearchParams<{ id: string; first?: string }>();
  const now = useNow();
  const l = lesson(id);
  if (!l) return <Redirect href="/" />;
  if (isLocked(getState(), l.level, now)) return <Redirect href="/account" />;
  // The key gives "Next lesson" a clean round rather than the last one's state.
  return <Round key={l.id} lesson={l} firstRun={first === '1'} />;
}
