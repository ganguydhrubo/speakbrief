import { router } from 'expo-router';
import { useState } from 'react';
import { dayOf, freePracticeLeft } from '../progress.ts';
import { Round } from '../round/Round.tsx';
import { getState } from '../store.ts';
import { S } from '../strings.ts';
import { useTheme } from '../theme.ts';
import { Card, Button, Screen, TopBar, Txt } from '../ui.tsx';

export default function FreeScreen() {
  const { c } = useTheme();
  // Decided once when the screen opens, so finishing the round does not swap the screen away.
  const [allowed] = useState(() => freePracticeLeft(getState(), dayOf(new Date()), Date.now()) !== 0);
  if (allowed) return <Round lesson={null} />;
  return (
    <Screen header={<TopBar title={S.free.title} />} footer={<Button title={S.account.seePlan} onPress={() => router.replace('/account')} />}>
      <Card tone="accent">
      <Txt v="heading">{S.account.freeUsed}</Txt>
      <Txt color={c.soft}>{S.account.proPoints[1]}</Txt>
      </Card>
    </Screen>
  );
}
