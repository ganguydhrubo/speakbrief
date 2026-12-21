import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, TextInput, View } from 'react-native';
import { deleteAccount, finishSignIn, getConfig, redeemCoupon, refreshAccount, serverUrl, signOut, startSignIn, type ServerConfig } from '../api.ts';
import { isPro } from '../progress.ts';
import { useNow, useStore } from '../store.ts';
import { S, fill } from '../strings.ts';
import { radius, space, type, useTheme } from '../theme.ts';
import { Button, Card, Icon, Label, Pill, Row, Screen, TopBar, Txt, tap } from '../ui.tsx';

// Sign-in by a one-time email code, the plan, and a place to use a coupon code.
export default function Account() {
  const { c } = useTheme();
  const account = useStore((s) => s.account);
  const [config, setConfig] = useState<ServerConfig | null>(null);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [coupon, setCoupon] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; good?: boolean } | null>(null);
  const hasServer = serverUrl() !== '';

  useEffect(() => {
    getConfig().then((r) => {
      if (r.ok) setConfig(r);
    });
    refreshAccount();
  }, []);

  const say = (r: { ok: boolean; error?: string; message?: string }) => setNote({ text: r.error === 'offline' || !r.message ? S.account.offline : r.message });

  const send = async () => {
    setBusy(true);
    setNote(null);
    const r = await startSignIn(email);
    setBusy(false);
    if (!r.ok) return say(r);
    setSentTo(email.trim().toLowerCase());
    setDevCode(r.devCode ?? null);
  };

  const verify = async () => {
    setBusy(true);
    setNote(null);
    const r = await finishSignIn(sentTo ?? email, code);
    setBusy(false);
    if (!r.ok) return say(r);
    tap('success');
    setSentTo(null);
    setCode('');
    setDevCode(null);
  };

  const redeem = async () => {
    setBusy(true);
    setNote(null);
    const r = await redeemCoupon(coupon);
    setBusy(false);
    if (!r.ok) return say(r);
    tap('success');
    setCoupon('');
    setNote({ text: fill(S.account.redeemed, { days: r.days }), good: true });
  };

  const remove = () =>
    Alert.alert(S.account.del, S.account.delBody, [
      { text: S.settings.cancel, style: 'cancel' },
      {
        text: S.account.delYes,
        style: 'destructive',
        onPress: async () => {
          if (!(await deleteAccount())) setNote({ text: S.account.offline });
        },
      },
    ]);

  const input = [type.body, { color: c.ink, borderWidth: 1, borderColor: c.line, borderRadius: radius.s, paddingHorizontal: space.m, minHeight: 52, backgroundColor: c.card }];
  const now = useNow();
  const pro = isPro({ account }, now);

  const message = note ? (
    <Txt v="small" color={note.good ? c.good : c.mid} accessibilityRole="alert">
      {note.text}
    </Txt>
  ) : null;

  if (!hasServer || config?.signIn === 'off') {
    return (
      <Screen header={<TopBar title={S.account.title} />}>
        <Txt color={c.soft}>{hasServer ? S.account.off : S.account.noServer}</Txt>
      </Screen>
    );
  }

  if (!account) {
    return (
      <Screen header={<TopBar title={S.account.title} />}>
        <Txt color={c.soft}>{S.account.why}</Txt>
        {sentTo === null ? (
          <Card style={{ gap: space.m }}>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder={S.account.email}
              placeholderTextColor={c.low}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              accessibilityLabel={S.account.email}
              style={input}
            />
            <Button title={S.account.sendCode} disabled={busy || !/^\S+@\S+\.\S{2,}$/.test(email.trim())} onPress={send} />
            {message}
          </Card>
        ) : (
          <Card style={{ gap: space.m }}>
            <Txt>{fill(S.account.codeSent, { email: sentTo })}</Txt>
            {devCode ? <Pill text={fill(S.account.testCode, { code: devCode })} tone="mid" /> : null}
            <TextInput
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
              placeholder={S.account.code}
              placeholderTextColor={c.low}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              autoFocus
              accessibilityLabel={S.account.code}
              style={[...input, { letterSpacing: 6, fontSize: 24, fontWeight: '700' }]}
            />
            <Button title={S.account.signIn} disabled={busy || code.length !== 6} onPress={verify} />
            <Button
              kind="ghost"
              title={S.account.different}
              onPress={() => {
                setSentTo(null);
                setCode('');
                setNote(null);
              }}
            />
            {message}
          </Card>
        )}
      </Screen>
    );
  }

  const until = account.proUntil ? new Date(account.proUntil * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';

  return (
    <Screen header={<TopBar title={S.account.title} />}>
      <View style={{ gap: 2 }}>
        <Label>{S.account.signedInAs}</Label>
        <Txt v="heading">{account.email}</Txt>
      </View>

      <Card tone="hero" style={{ gap: space.s }}>
        <Txt v="title" color={c.onHero}>
          {pro ? S.account.planPro : S.account.planFree}
        </Txt>
        {pro ? (
          <Txt color={c.onHeroSoft}>
            {fill(S.account.until, { date: until })} {'·'} {account.proSource === 'dodo' ? S.account.fromSubscription : S.account.fromCoupon}
          </Txt>
        ) : null}
      </Card>

      {!pro ? (
        <Card style={{ gap: space.m }}>
          <Txt v="heading">{S.account.proTitle}</Txt>
          {S.account.proPoints.map((p) => (
            <Row key={p} gap={space.s} style={{ alignItems: 'flex-start' }}>
              <Icon name="check" color={c.good} size={20} />
              <Txt style={{ flex: 1 }}>{p}</Txt>
            </Row>
          ))}
          <Txt color={c.soft}>
            {config && config.billing !== 'off' ? S.account.subscribe : S.account.subscribeNotOpen}
            {config?.priceLabel ? ` ${config.priceLabel}.` : ''}
          </Txt>
          {config && config.billing !== 'off' && config.websiteUrl ? (
            <Txt v="strong" selectable>
              {config.websiteUrl.replace(/^https?:\/\//, '')}
            </Txt>
          ) : null}
        </Card>
      ) : null}

      <Card style={{ gap: space.m }}>
        <Txt v="heading">{S.account.haveCode}</Txt>
        <TextInput
          value={coupon}
          onChangeText={(t) => setCoupon(t.toUpperCase())}
          placeholder={S.account.codePlaceholder}
          placeholderTextColor={c.low}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel={S.account.codePlaceholder}
          style={input}
        />
        <Button kind="quiet" title={S.account.redeem} disabled={busy || coupon.trim().length < 6} onPress={redeem} />
        {message}
      </Card>

      <Button
        kind="ghost"
        title={S.account.signOut}
        onPress={async () => {
          await signOut();
          router.back();
        }}
      />
      <Button kind="ghost" title={S.account.del} onPress={remove} />
    </Screen>
  );
}
