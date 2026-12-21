import { Redirect, useLocalSearchParams } from 'expo-router';
import { lesson } from '../../content.ts';
import { Round } from '../../round/Round.tsx';

export default function RoundScreen() {
  const { id, first } = useLocalSearchParams<{ id: string; first?: string }>();
  const l = lesson(id);
  if (!l) return <Redirect href="/" />;
  // The key gives "Next lesson" a clean round rather than the last one's state.
  return <Round key={l.id} lesson={l} firstRun={first === '1'} />;
}
