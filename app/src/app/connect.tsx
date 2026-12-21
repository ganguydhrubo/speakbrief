import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { AI_PRESETS, AiError, listModels, type AiPreset } from '../../../shared/ai.ts';
import { serverUrl } from '../api.ts';
import { loadSecrets, setAiKey } from '../secrets.ts';
import { setState, useStore } from '../store.ts';
import { APP_NAME, S } from '../strings.ts';
import { radius, space, type, useTheme } from '../theme.ts';
import { Button, Card, Icon, Label, Pill, Row, Screen, TopBar, Txt, tap } from '../ui.tsx';

const b64url = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// The model offered first for a key: the preset's own, else a free or small one if the
// provider lists any, else the first in the list.
function firstChoice(preset: AiPreset, models: string[]): string {
  if (preset.defaultModel && (models.length === 0 || models.includes(preset.defaultModel))) return preset.defaultModel;
  return models.find((m) => m.endsWith(':free')) ?? models.find((m) => /mini|flash|haiku|lite|small/i.test(m)) ?? models[0] ?? preset.defaultModel;
}

function shortList(models: string[], chosen: string): string[] {
  const liked = models.filter((m) => m.endsWith(':free') || /mini|flash|haiku|lite|small|oss/i.test(m));
  return [...new Set([chosen, ...liked, ...models])].filter(Boolean).slice(0, 14);
}

// Connect the learner's own AI: by a pasted key, or by OpenRouter's sign-in for apps.
export default function Connect() {
  const { c } = useTheme();
  const ai = useStore((s) => s.ai);
  const [open, setOpen] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; good?: boolean } | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const secure = serverUrl().startsWith('https://');

  const save = async (preset: AiPreset, secret: string, via: 'key' | 'openrouter') => {
    setBusy(true);
    setNote(null);
    try {
      const list = await listModels({ kind: preset.kind, baseUrl: preset.baseUrl, key: secret });
      const model = firstChoice(preset, list);
      await loadSecrets();
      await setAiKey(secret);
      setState((s) => ({ ...s, ai: { presetId: preset.id, name: preset.name, kind: preset.kind, baseUrl: preset.baseUrl, model, via } }));
      setModels(shortList(list, model));
      setKey('');
      setOpen(null);
      tap('success');
      setNote({ text: S.connect.saved, good: true });
    } catch (e) {
      setNote({ text: e instanceof AiError && [400, 401, 403].includes(e.status) ? S.connect.badKey : S.connect.noReach });
    }
    setBusy(false);
  };

  const openRouter = async () => {
    setBusy(true);
    setNote(null);
    try {
      // PKCE: the secret half stays on the phone; only its SHA-256 goes out with the request.
      const verifier = b64url(btoa(String.fromCharCode(...Crypto.getRandomBytes(32))));
      const state = b64url(btoa(String.fromCharCode(...Crypto.getRandomBytes(18))));
      const challenge = b64url(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }));
      const callback = `${serverUrl()}/oauth/openrouter?state=${state}`;
      const url = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(callback)}&code_challenge=${challenge}&code_challenge_method=S256&key_label=${encodeURIComponent(APP_NAME)}`;
      const result = await WebBrowser.openAuthSessionAsync(url, 'speakbrief://connect');
      if (result.type !== 'success') {
        setBusy(false);
        return;
      }
      const back = new URL(result.url);
      const code = back.searchParams.get('code');
      if (!code || back.searchParams.get('state') !== state) throw new AiError('state');
      const res = await fetch('https://openrouter.ai/api/v1/auth/keys', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
      });
      const body = (await res.json()) as { key?: string };
      if (!res.ok || !body.key) throw new AiError('exchange', res.status);
      await save(AI_PRESETS.find((p) => p.id === 'openrouter')!, body.key, 'openrouter');
    } catch {
      setNote({ text: S.connect.noReach });
      setBusy(false);
    }
  };

  const disconnect = async () => {
    await setAiKey(null);
    setState((s) => ({ ...s, ai: null }));
    setModels([]);
    setNote(null);
  };

  return (
    <Screen header={<TopBar title={S.connect.title} />}>
      <Txt color={c.soft}>{S.connect.body}</Txt>

      {ai ? (
        <Card tone="accent" style={{ gap: space.m }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Label color={c.good}>{S.connect.current}</Label>
              <Txt v="heading">{ai.name}</Txt>
              <Txt v="small" color={c.soft}>
                {S.connect.model}: {ai.model}
              </Txt>
            </View>
            <Icon name="check" color={c.good} size={28} />
          </Row>
          {models.length > 1 ? (
            <View style={{ gap: space.s }}>
              <Label>{S.connect.pickModel}</Label>
              <Row gap={space.s} style={{ flexWrap: 'wrap' }}>
                {models.map((m) => (
                  <Pressable
                    key={m}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: m === ai.model }}
                    onPress={() => {
                      tap('select');
                      setState((s) => (s.ai ? { ...s, ai: { ...s.ai, model: m } } : s));
                    }}
                    style={{ minHeight: 40, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 2, borderColor: m === ai.model ? c.accent : c.line, backgroundColor: c.card, paddingHorizontal: space.m }}>
                    <Txt v="small">{m}</Txt>
                  </Pressable>
                ))}
              </Row>
            </View>
          ) : null}
          <Button kind="quiet" title={S.connect.disconnect} onPress={disconnect} style={{ alignSelf: 'flex-start', minHeight: 48 }} />
        </Card>
      ) : null}

      {note ? (
        <Txt v="small" color={note.good ? c.good : c.mid} accessibilityRole="alert">
          {note.text}
        </Txt>
      ) : null}

      <Card style={{ gap: space.m }}>
        <Txt v="heading">{S.connect.openrouter}</Txt>
        <Txt color={c.soft}>{S.connect.openrouterBody}</Txt>
        <Button title={S.connect.openrouter} disabled={busy || !secure} onPress={openRouter} />
        {!secure ? (
          <Txt v="small" color={c.soft}>
            {S.connect.openrouterNeeds}
          </Txt>
        ) : null}
      </Card>

      <Label>{S.connect.orKey}</Label>
      {AI_PRESETS.map((p) => (
        <Card key={p.id} style={{ gap: space.m, padding: space.l }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open === p.id }}
            accessibilityLabel={`${p.name}. ${p.free ? S.connect.freeTier : S.connect.paid}`}
            onPress={() => {
              tap();
              setOpen(open === p.id ? null : p.id);
              setKey('');
              setNote(null);
            }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Txt v="strong">{p.name}</Txt>
                <Pill text={p.free ? S.connect.freeTier : S.connect.paid} tone={p.free ? 'good' : 'low'} />
              </View>
              <Icon name="chevron" color={c.soft} size={20} />
            </Row>
          </Pressable>
          {open === p.id ? (
            <View style={{ gap: space.m }}>
              <TextInput
                value={key}
                onChangeText={setKey}
                placeholder={S.connect.key}
                placeholderTextColor={c.low}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                accessibilityLabel={S.connect.key}
                style={[type.body, { color: c.ink, borderWidth: 1, borderColor: c.line, borderRadius: radius.s, paddingHorizontal: space.m, minHeight: 52 }]}
              />
              <Button title={busy ? S.connect.testing : S.connect.test} disabled={busy || key.trim().length < 8} onPress={() => save(p, key.trim(), 'key')} />
              <Button kind="ghost" title={S.connect.getKey} onPress={() => WebBrowser.openBrowserAsync(p.keyPage)} />
            </View>
          ) : null}
        </Card>
      ))}

      <Txt v="small" color={c.soft}>
        {S.connect.private}
      </Txt>
      <Txt v="small" color={c.soft}>
        {S.connect.later}
      </Txt>
    </Screen>
  );
}
