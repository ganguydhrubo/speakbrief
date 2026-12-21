import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, TextInput } from 'react-native';
import { getConfig } from '../api.ts';
import { refreshQuota } from '../coach.ts';
import { LanguagePicker, ReminderPicker } from '../components/Pickers.tsx';
import { setReminder } from '../reminder.ts';
import { eraseAll, setState, useStore } from '../store.ts';
import { S, fill } from '../strings.ts';
import { radius, space, type, useTheme } from '../theme.ts';
import { Button, Card, Icon, Row, Screen, TopBar, Txt, tap } from '../ui.tsx';

const THEMES = [
  ['system', S.settings.themeSystem],
  ['light', S.settings.themeLight],
  ['dark', S.settings.themeDark],
] as const;

export default function Settings() {
  const { c } = useTheme();
  const theme = useStore((s) => s.settings.theme);
  const saved = useStore((s) => s.settings.coachUrl);
  const [url, setUrl] = useState(saved);

  const erase = () =>
    Alert.alert(S.settings.erase, S.settings.eraseBody, [
      { text: S.settings.cancel, style: 'cancel' },
      {
        text: S.settings.eraseYes,
        style: 'destructive',
        onPress: () => {
          setReminder(false, 0, 0);
          eraseAll();
          router.replace('/welcome');
        },
      },
    ]);

  return (
    <Screen header={<TopBar title={S.settings.title} />}>
      <Card style={{ gap: space.m }}>
        <Txt v="heading">{S.settings.reminder}</Txt>
        <ReminderPicker />
      </Card>

      <Card style={{ gap: space.m }}>
        <Txt v="heading">{S.settings.theme}</Txt>
        <Row gap={space.s} style={{ alignItems: 'stretch' }}>
          {THEMES.map(([key, name]) => (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityState={{ selected: theme === key }}
              onPress={() => {
                tap('select');
                setState((s) => ({ ...s, settings: { ...s.settings, theme: key } }));
              }}
              style={{ flex: 1, minHeight: 48, borderRadius: radius.s, borderWidth: 2, borderColor: theme === key ? c.accent : c.line, backgroundColor: theme === key ? c.accentSoft : 'transparent', alignItems: 'center', justifyContent: 'center', padding: space.s }}>
              <Txt v="small" style={{ textAlign: 'center', fontWeight: theme === key ? '700' : '500' }}>
                {name}
              </Txt>
            </Pressable>
          ))}
        </Row>
      </Card>

      <Card style={{ gap: space.m }}>
        <Txt v="heading">{S.settings.language}</Txt>
        <LanguagePicker />
      </Card>

      <Card style={{ gap: space.m }}>
        <Txt v="heading">{S.settings.coach}</Txt>
        <Txt v="small" color={c.soft}>
          {S.settings.coachBody}
        </Txt>
        <TextInput
          value={url}
          onChangeText={setUrl}
          onEndEditing={() => {
            setState((s) => ({ ...s, settings: { ...s.settings, coachUrl: url.trim() }, quota: null }));
            getConfig();
            refreshQuota();
          }}
          placeholder="https://"
          placeholderTextColor={c.low}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          accessibilityLabel={S.settings.coach}
          style={[type.body, { color: c.ink, borderWidth: 1, borderColor: c.line, borderRadius: radius.s, paddingHorizontal: space.m, minHeight: 48 }]}
        />
      </Card>

      <Button kind="quiet" title={S.account.title} icon={<Icon name="user" color={c.ink} size={20} />} onPress={() => router.push('/account')} />
      <Button kind="quiet" title={S.connect.title} icon={<Icon name="link" color={c.ink} size={20} />} onPress={() => router.push('/connect')} />
      <Button kind="quiet" title={S.settings.privacy} icon={<Icon name="check" color={c.ink} size={20} />} onPress={() => router.push('/privacy')} />
      <Button kind="ghost" title={S.settings.erase} onPress={erase} />
      <Txt v="small" color={c.soft} style={{ textAlign: 'center' }}>
        {fill(S.settings.version, { v: Constants.expoConfig?.version ?? '1.0.0' })}
      </Txt>
    </Screen>
  );
}
