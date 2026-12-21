import { DurableObject } from 'cloudflare:workers';
import { coach, quotaFor, type Counter } from './coach.ts';
import { pickProvider, type ProviderEnv } from './providers.ts';

type Env = ProviderEnv & {
  COUNTER: DurableObjectNamespace<TryCounter>;
  DAILY_LIMIT?: string;
  GLOBAL_DAILY_LIMIT?: string;
};

// One small object per counting key ("2026-12-21:<device>"). A Durable Object handles one
// request at a time, so two taps at once cannot both take the last try.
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

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: HEADERS });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });

    const provider = pickProvider(env);
    const deps = {
      provider,
      counter: counter(env),
      dailyLimit: Number(env.DAILY_LIMIT) || undefined,
      globalDailyLimit: Number(env.GLOBAL_DAILY_LIMIT) || undefined,
      // Only the reason for a failure is logged. The learner's words are never logged.
      log: (line: string) => console.log(line),
    };

    if (request.method === 'GET' && url.pathname === '/health') {
      return json(200, { ok: true, coach: provider.name === 'mock' ? 'mock' : 'live' });
    }

    if (request.method === 'GET' && url.pathname === '/quota') {
      const deviceId = url.searchParams.get('deviceId') ?? '';
      if (!/^[A-Za-z0-9-]{16,64}$/.test(deviceId)) return json(400, { ok: false, error: 'bad_request', message: 'deviceId is missing or malformed.' });
      return json(200, { ok: true, quota: await quotaFor(deviceId, deps) });
    }

    if (request.method === 'POST' && url.pathname === '/coach') {
      let body: unknown;
      try {
        const raw = await request.text();
        if (raw.length > 8000) return json(413, { ok: false, error: 'bad_request', message: 'The request is too large.' });
        body = JSON.parse(raw);
      } catch {
        return json(400, { ok: false, error: 'bad_request', message: 'The request is not valid JSON.' });
      }
      const { status, reply } = await coach(body, deps);
      return json(status, reply);
    }

    return json(404, { ok: false, error: 'bad_request', message: 'Not found.' });
  },
};
