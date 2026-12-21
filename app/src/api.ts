import { dayOf, type State } from './progress.ts';
import { loadSecrets, sessionToken, setSessionToken } from './secrets.ts';
import { getState, setState } from './store.ts';

// Calls to the coach server for accounts: sign-in, plan, coupons, saved progress.

export type ServerConfig = { coach: 'mock' | 'live'; signIn: 'off' | 'email' | 'dev'; billing: 'off' | 'test' | 'live'; priceLabel: string; websiteUrl: string; limits: { free: number; pro: number }; paywall: boolean };
export type ServerUser = { email: string; plan: 'free' | 'pro'; proUntil: number | null; proSource: string | null; billingStatus: string | null };
export type Outcome<T> = ({ ok: true } & T) | { ok: false; error: string; message: string };

export function serverUrl(): string {
  return getState().settings.coachUrl.trim().replace(/\/+$/, '');
}

const OFFLINE = { ok: false as const, error: 'offline', message: '' };

export async function call<T>(method: string, path: string, body?: unknown, timeoutMs = 15_000): Promise<Outcome<T>> {
  const base = serverUrl();
  if (!base) return { ok: false, error: 'no_server', message: '' };
  await loadSecrets();
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeoutMs);
  try {
    const token = sessionToken();
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: stop.signal,
    });
    const json = (await res.json()) as Outcome<T>;
    // The server no longer knows this session: sign out on the phone too.
    if (!json.ok && json.error === 'signed_out' && token) await forgetAccount();
    return json;
  } catch {
    return OFFLINE;
  } finally {
    clearTimeout(timer);
  }
}

export async function getConfig(): Promise<Outcome<ServerConfig>> {
  const r = await call<ServerConfig>('GET', '/config');
  if (r.ok && r.paywall !== getState().paywall) setState((s) => ({ ...s, paywall: r.paywall }));
  return r;
}

function remember(user: ServerUser): void {
  setState((s) => ({ ...s, account: { email: user.email, proUntil: user.proUntil, proSource: user.proSource } }));
}

async function forgetAccount(): Promise<void> {
  await setSessionToken(null);
  setState((s) => ({ ...s, account: null, quota: null }));
}

export const startSignIn = (email: string) => call<{ sent: true; devCode?: string }>('POST', '/auth/start', { email });

export async function finishSignIn(email: string, code: string): Promise<Outcome<{ user: ServerUser }>> {
  const r = await call<{ token: string; user: ServerUser }>('POST', '/auth/verify', { email, code });
  if (!r.ok) return r;
  await setSessionToken(r.token);
  remember(r.user);
  await syncProgress();
  return { ok: true, user: r.user };
}

// Asks the server who this is and what plan they have. Quietly does nothing when offline.
export async function refreshAccount(): Promise<void> {
  await loadSecrets();
  if (!sessionToken()) return;
  const r = await call<{ user: ServerUser; quota: { used: number; limit: number } }>('GET', '/me');
  if (r.ok) {
    remember(r.user);
    setState((s) => ({ ...s, quota: { ...r.quota, day: dayOf(new Date()) } }));
  }
}

export async function signOut(): Promise<void> {
  await call('POST', '/auth/signout');
  await forgetAccount();
}

export async function deleteAccount(): Promise<boolean> {
  const r = await call('DELETE', '/me');
  if (r.ok) await forgetAccount();
  return r.ok;
}

export async function redeemCoupon(code: string): Promise<Outcome<{ user: ServerUser; days: number }>> {
  const r = await call<{ user: ServerUser; days: number }>('POST', '/coupon/redeem', { code });
  if (r.ok) remember(r.user);
  return r;
}

type Saved = Pick<State, 'attempts' | 'skills' | 'streak' | 'xp'>;

// Keeps progress in step with the account. Whichever side has more finished rounds wins:
// a new phone takes the account's progress; a phone that has done more sends its own.
export async function syncProgress(): Promise<void> {
  await loadSecrets();
  if (!sessionToken()) return;
  const local = getState();
  const r = await call<{ progress: { data: Saved; rounds: number } | null }>('GET', '/progress');
  if (!r.ok) return;
  const remote = r.progress;
  if (remote && remote.rounds > local.attempts.length && Array.isArray(remote.data?.attempts)) {
    setState((s) => ({ ...s, attempts: remote.data.attempts, skills: remote.data.skills ?? {}, streak: remote.data.streak ?? s.streak, xp: remote.data.xp ?? 0, firstRunDone: true }));
    return;
  }
  if (!remote || local.attempts.length > remote.rounds) await saveProgress();
}

export async function saveProgress(): Promise<void> {
  await loadSecrets();
  if (!sessionToken()) return;
  const s = getState();
  const data: Saved = { attempts: s.attempts, skills: s.skills, streak: s.streak, xp: s.xp };
  await call('PUT', '/progress', { data, rounds: s.attempts.length });
}
