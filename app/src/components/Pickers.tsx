import * as Localization from 'expo-localization';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Switch, View } from 'react-native';
import { clock, setReminder, shift } from '../reminder.ts';
import { setState, useStore } from '../store.ts';
import { S, fill } from '../strings.ts';
import { radius, space, useTheme } from '../theme.ts';
import { Button, Icon, Row, Txt, tap } from '../ui.tsx';
import { phoneLocales } from '../useSpeech.ts';

const NAMES: Record<string, string> = {
  'en-IN': 'English (India)',
  'en-US': 'English (United States)',
  'en-GB': 'English (United Kingdom)',
  'en-AU': 'English (Australia)',
  'hi-IN': 'Hindi',
  'bn-IN': 'Bengali (India)',
  'bn-BD': 'Bengali (Bangladesh)',
  'es-ES': 'Spanish (Spain)',
  'es-MX': 'Spanish (Mexico)',
  'es-US': 'Spanish (United States)',
  'fr-FR': 'French',
  'de-DE': 'German',
  'pt-BR': 'Portuguese (Brazil)',
  'id-ID': 'Indonesian',
  'ta-IN': 'Tamil',
  'te-IN': 'Telugu',
  'mr-IN': 'Marathi',
  'gu-IN': 'Gujarati',
  'kn-IN': 'Kannada',
  'ml-IN': 'Malayalam',
  'ur-IN': 'Urdu (India)',
  'ur-PK': 'Urdu (Pakistan)',
  'ar-SA': 'Arabic',
  'ja-JP': 'Japanese',
  'ko-KR': 'Korean',
};

// Shown only when the phone will not say which languages it has.
const COMMON = ['en-US', 'en-GB', 'en-IN', 'es-ES', 'fr-FR', 'de-DE', 'pt-BR'];

// The languages offered are the ones this phone reports. When the phone reports none
// (Android 12 and below, or no speech service), a short common list is shown and marked as
// not checked, so nothing is promised that was not seen.
export function LanguagePicker({ max }: { max?: number }) {
  const { c } = useTheme();
  const locale = useStore((s) => s.settings.locale);
  const [phone, setPhone] = useState<{ locales: string[]; installed: string[] } | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    phoneLocales().then(setPhone);
  }, []);

  const mine = Localization.getLocales()[0]?.languageTag ?? 'en-US';
  const known = phone && phone.locales.length > 0;
  const first = [locale, mine, ...COMMON];
  const pool = known ? [...first.filter((l) => phone.locales.includes(l)), ...phone.locales] : first;
  const list = [...new Set(pool)].slice(0, max ?? 60);

  const download = async (tag: string) => {
    setDownloading(tag);
    try {
      await ExpoSpeechRecognitionModule.androidTriggerOfflineModelDownload({ locale: tag });
      setPhone(await phoneLocales());
    } catch {
      // The phone declined; the language still works through its online service.
    }
    setDownloading(null);
  };

  return (
    <View style={{ gap: space.s }}>
      <Txt v="small" color={c.soft}>
        {known ? S.settings.languageBody : S.settings.languageUnknown}
      </Txt>
      <View accessibilityRole="radiogroup" style={{ gap: space.s }}>
        {list.map((tag) => {
          const on = tag === locale;
          const local = !!phone?.installed.includes(tag);
          return (
            <Pressable
              key={tag}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${NAMES[tag] ?? tag}. ${local ? S.settings.onDevice : ''}`}
              onPress={() => {
                tap('select');
                setState((s) => ({ ...s, settings: { ...s.settings, locale: tag } }));
              }}
              style={{ minHeight: 52, borderRadius: radius.s, borderWidth: 2, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accentSoft : c.card, paddingHorizontal: space.l, paddingVertical: space.s, justifyContent: 'center' }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <Txt v="strong">{NAMES[tag] ?? tag}</Txt>
                  {known ? (
                    <Txt v="small" color={c.soft}>
                      {local ? S.settings.onDevice : S.settings.online}
                    </Txt>
                  ) : null}
                </View>
                {on ? <Icon name="check" color={c.accent} /> : null}
              </Row>
            </Pressable>
          );
        })}
      </View>
      {known && Platform.OS === 'android' && !phone.installed.includes(locale) ? (
        <Button kind="quiet" title={S.settings.download} disabled={downloading !== null} onPress={() => download(locale)} />
      ) : null}
      {known ? (
        <Txt v="small" color={c.soft}>
          {phone.installed.includes(locale) ? S.settings.onDeviceBody : S.settings.onlineBody}
        </Txt>
      ) : null}
    </View>
  );
}

export function ReminderPicker() {
  const { c } = useTheme();
  const r = useStore((s) => s.settings.reminder);
  const [denied, setDenied] = useState(false);

  const apply = async (next: { on: boolean; hour: number; minute: number }) => {
    setState((s) => ({ ...s, settings: { ...s.settings, reminder: next } }));
    const ok = await setReminder(next.on, next.hour, next.minute);
    setDenied(next.on && !ok);
    if (next.on && !ok) setState((s) => ({ ...s, settings: { ...s.settings, reminder: { ...next, on: false } } }));
  };

  return (
    <View style={{ gap: space.m }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="strong" style={{ flex: 1 }}>
          {r.on ? fill(S.setup.reminderOn, { time: clock(r.hour, r.minute) }) : S.setup.reminderOff}
        </Txt>
        <Switch
          accessibilityLabel={S.settings.reminder}
          value={r.on}
          onValueChange={(on) => {
            tap('select');
            apply({ ...r, on });
          }}
          trackColor={{ true: c.accent, false: c.line }}
          thumbColor={c.card}
        />
      </Row>
      {r.on ? (
        <Row gap={space.s}>
          <Button kind="quiet" title={S.setup.earlier} onPress={() => apply({ ...r, ...shift(r.hour, r.minute, -30) })} style={{ flex: 1, minHeight: 48 }} />
          <Button kind="quiet" title={S.setup.later} onPress={() => apply({ ...r, ...shift(r.hour, r.minute, 30) })} style={{ flex: 1, minHeight: 48 }} />
        </Row>
      ) : null}
      {denied ? (
        <Txt v="small" color={c.mid} accessibilityRole="alert">
          {S.setup.notifDenied}
        </Txt>
      ) : null}
    </View>
  );
}
