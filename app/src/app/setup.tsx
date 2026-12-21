import { router } from 'expo-router';
import { LanguagePicker, ReminderPicker } from '../components/Pickers.tsx';
import { setState } from '../store.ts';
import { S } from '../strings.ts';
import { space, useTheme } from '../theme.ts';
import { Wordmark, Button, Card, Screen, Txt } from '../ui.tsx';

// Shown once, after the first side by side. These are the only two things the app asks.
export default function Setup() {
  const { c } = useTheme();
  return (
    <Screen
      footer={
        <Button
          title={S.setup.done}
          onPress={() => {
            setState((s) => ({ ...s, setupDone: true }));
            router.replace('/');
          }}
        />
      }>
      <Wordmark size={20} />
      <Txt v="title" accessibilityRole="header">
        {S.setup.title}
      </Txt>
      <Card style={{ gap: space.m }}>
        <Txt v="heading">{S.setup.reminderTitle}</Txt>
        <Txt color={c.soft}>{S.setup.reminderBody}</Txt>
        <ReminderPicker />
      </Card>
      <Card style={{ gap: space.m }}>
        <Txt v="heading">{S.setup.languageTitle}</Txt>
        <LanguagePicker max={6} />
      </Card>
    </Screen>
  );
}
