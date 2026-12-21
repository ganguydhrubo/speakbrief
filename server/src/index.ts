import { DurableObject } from 'cloudflare:workers';
import {
  bearer,
  createCoupon,
  deleteAccount,
  finishSignIn,
  publicUser,
  readProgress,
  redeemCoupon,
  signOut,
  startSignIn,
  userFor,
  writeProgress,
  type AccountDeps,
  type Db,
  type Mailer,
  type User,
} from './account.ts';
import { billingState, createCheckout, createPortal, handleWebhook, type BillingEnv } from './billing.ts';
import { coach, quotaFor, type Counter, type Deps } from './coach.ts';
import { pickProvider, type ProviderEnv } from './providers.ts';

type Env = ProviderEnv &
  BillingEnv & {
    COUNTER: DurableObjectNamespace<TryCounter>;
    DB: D1Database;
    DAILY_LIMIT?: string;
    PRO_DAILY_LIMIT?: string;
    GLOBAL_DAILY_LIMIT?: string;
    // Secrets
    PEPPER?: string;
    RESEND_API_KEY?: string;
    ADMIN_TOKEN?: string;
    // Settings
    MAIL_FROM?: string;
    DEV_AUTH?: string;
    PRICE_LABEL?: string;
    WEBSITE_URL?: string;
    PAYWALL?: string;
  };

// One small object per counting key ("2026-12-21:<device or account>"). A Durable Object
// handles one request at a time, so two taps at once cannot both take the last try.
export class TryCounter extends DurableObject<Env> {
  async take(limit: number): Promise<{ allowed: boolean; used: number }> {
    const used = ((await this.ctx.storage.get<number>('n')) ?? 0) + 1;
    if (used > limit) return { allowed: false, used: used - 1 };
    await this.ctx.storage.put('n', used);
    // Yesterday's counters clean themselves up.
    if (used === 1) await this.ctx.storage.setAlarm(Date.now() + 48 * 60 * 60 * 1000);
    return { allowed: true, used };
  }

  async refund(): Promise<void> {
    const used = (await this.ctx.storage.get<number>('n')) ?? 0;
    if (used > 0) await this.ctx.storage.put('n', used - 1);
  }

  async peek(): Promise<number> {
    return (await this.ctx.storage.get<number>('n')) ?? 0;
  }

  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}

function counter(env: Env): Counter {
  const stub = (key: string) => env.COUNTER.get(env.COUNTER.idFromName(key));
  return {
    take: (key, limit) => stub(key).take(limit),
    refund: (key) => stub(key).refund(),
    peek: (key) => stub(key).peek(),
  };
}

function d1(db: D1Database): Db {
  return {
    async run(sql, ...params) {
      const r = await db.prepare(sql).bind(...params).run();
      return { changes: r.meta.changes ?? 0 };
    },
    first: <T>(sql: string, ...params: unknown[]) => db.prepare(sql).bind(...params).first<T>(),
  };
}

// Sends one email through Resend (POST https://api.resend.com/emails).
function resend(env: Env): Mailer | null {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return null;
  return async (to, subject, text) => {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: env.MAIL_FROM, to, subject, text }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };
}

function accountDeps(env: Env): AccountDeps | null {
  const mail = resend(env);
  // The code-in-the-reply shortcut exists only where there is no mail key at all.
  const devAuth = env.DEV_AUTH === '1' && !env.RESEND_API_KEY;
  const pepper = env.PEPPER || (devAuth ? 'dev-only-pepper' : '');
  if (!pepper || !env.DB) return null;
  return { db: d1(env.DB), mail, pepper, devAuth };
}

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  // Sign-in uses a bearer token, never a cookie, so any site may call these routes safely.
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, authorization',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: HEADERS });
const send = (r: { status: number; body: unknown }) => json(r.status, r.body);
const refuse = (status: number, error: string, message: string) => json(status, { ok: false, error, message });

async function readJson(request: Request, max = 8000): Promise<unknown | Response> {
  const raw = await request.text();
  if (raw.length > max) return refuse(413, 'bad_request', 'The request is too large.');
  try {
    return JSON.parse(raw);
  } catch {
    return refuse(400, 'bad_request', 'The request is not valid JSON.');
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const route = `${request.method} ${url.pathname}`;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });

    const provider = pickProvider(env);
    const freeLimit = Number(env.DAILY_LIMIT) || 15;
    const proLimit = Number(env.PRO_DAILY_LIMIT) || 100;
    const acct = accountDeps(env);
    const now = Math.floor(Date.now() / 1000);

    const token = bearer(request.headers.get('authorization'));
    const user: User | null = acct ? await userFor(token, acct) : null;
    const isPro = !!user && user.pro_until !== null && user.pro_until > now;

    const coachDeps: Deps = {
      provider,
      counter: counter(env),
      dailyLimit: freeLimit,
      globalDailyLimit: Number(env.GLOBAL_DAILY_LIMIT) || undefined,
      // A signed-in account is counted as one person on every phone.
      who: user ? { key: `u:${user.id}`, limit: isPro ? proLimit : freeLimit } : undefined,
      // Only the reason for a failure is logged. The learner's words are never logged.
      log: (line: string) => console.log(line),
    };

    switch (route) {
      case 'GET /health':
        return json(200, { ok: true, coach: provider.name === 'mock' ? 'mock' : 'live' });

      // What the app and the website need to know before showing sign-in or a price.
      case 'GET /config':
        return json(200, {
          ok: true,
          coach: provider.name === 'mock' ? 'mock' : 'live',
          signIn: !acct ? 'off' : acct.mail ? 'email' : acct.devAuth ? 'dev' : 'off',
          billing: billingState(env),
          priceLabel: env.PRICE_LABEL || '',
          websiteUrl: env.WEBSITE_URL || '',
          // "on" makes lessons above the first level and unlimited free practice paid features.
          paywall: ['on', '1', 'true', 'yes'].includes(String(env.PAYWALL ?? '').toLowerCase()),
          limits: { free: freeLimit, pro: proLimit },
        });

      // Sign in with OpenRouter: OpenRouter sends the browser here with a one-time code, and
      // this hands it to the app. The code is useless without the secret the app kept, so the
      // server never has the means to get the learner's key.
      case 'GET /oauth/openrouter': {
        const code = url.searchParams.get('code') ?? '';
        const state = url.searchParams.get('state') ?? '';
        if (!/^[A-Za-z0-9._~-]{1,400}$/.test(code) || !/^[A-Za-z0-9._~-]{1,200}$/.test(state)) return refuse(400, 'bad_request', 'The sign-in did not complete.');
        return new Response(null, { status: 302, headers: { location: `speakbrief://connect?provider=openrouter&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`, 'cache-control': 'no-store' } });
      }

      case 'GET /quota': {
        const deviceId = url.searchParams.get('deviceId') ?? '';
        if (!user && !/^[A-Za-z0-9-]{16,64}$/.test(deviceId)) return refuse(400, 'bad_request', 'deviceId is missing or malformed.');
        return json(200, { ok: true, quota: await quotaFor(deviceId, coachDeps) });
      }

      case 'POST /coach': {
        const body = await readJson(request);
        if (body instanceof Response) return body;
        const { status, reply } = await coach(body, coachDeps);
        return json(status, reply);
      }

      case 'POST /billing/webhook': {
        if (!acct) return refuse(503, 'accounts_off', 'Accounts are not set up on this server.');
        const raw = await request.text();
        if (raw.length > 100_000) return refuse(413, 'bad_request', 'The request is too large.');
        return send(await handleWebhook(raw, { id: request.headers.get('webhook-id'), timestamp: request.headers.get('webhook-timestamp'), signature: request.headers.get('webhook-signature') }, env, acct));
      }
    }

    // Everything below needs the accounts database.
    if (!acct) return route.startsWith('POST /auth') || url.pathname === '/me' ? refuse(503, 'accounts_off', 'Accounts are not set up on this server.') : refuse(404, 'bad_request', 'Not found.');

    switch (route) {
      case 'POST /auth/start': {
        const body = await readJson(request);
        return body instanceof Response ? body : send(await startSignIn(body, acct));
      }
      case 'POST /auth/verify': {
        const body = await readJson(request);
        return body instanceof Response ? body : send(await finishSignIn(body, acct));
      }
      case 'POST /admin/coupon': {
        // The owner's own route for making coupons. Off unless an admin token is set.
        const given = request.headers.get('x-admin-token') ?? '';
        if (!env.ADMIN_TOKEN || given.length !== env.ADMIN_TOKEN.length || given !== env.ADMIN_TOKEN) return refuse(404, 'bad_request', 'Not found.');
        const body = await readJson(request);
        return body instanceof Response ? body : send(await createCoupon(body, acct));
      }
    }

    // Everything below needs a signed-in account.
    const known = ['POST /auth/signout', 'GET /me', 'DELETE /me', 'GET /progress', 'PUT /progress', 'POST /coupon/redeem', 'POST /billing/checkout', 'POST /billing/portal'];
    if (!known.includes(route)) return refuse(404, 'bad_request', 'Not found.');
    if (!user) return refuse(401, 'signed_out', 'Please sign in again.');

    switch (route) {
      case 'POST /auth/signout':
        await signOut(token, acct);
        return json(200, { ok: true });
      case 'GET /me':
        return json(200, { ok: true, user: publicUser(user, now), quota: await quotaFor('', coachDeps) });
      case 'DELETE /me':
        await deleteAccount(user, acct);
        return json(200, { ok: true });
      case 'GET /progress':
        return json(200, { ok: true, progress: await readProgress(user, acct) });
      case 'PUT /progress': {
        const body = await readJson(request, 250_000);
        return body instanceof Response ? body : send(await writeProgress(user, body, acct));
      }
      case 'POST /coupon/redeem': {
        const body = await readJson(request);
        return body instanceof Response ? body : send(await redeemCoupon(user, body, acct));
      }
      case 'POST /billing/checkout':
        return send(await createCheckout(user, env));
      case 'POST /billing/portal':
        return send(await createPortal(user, env));
    }
    return refuse(404, 'bad_request', 'Not found.');
  },
};
