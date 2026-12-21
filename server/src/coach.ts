import { buildSystemPrompt, buildUserPrompt } from '../../shared/prompt.ts';
import {
  CONV_IDS,
  DAILY_LIMIT,
  MAX_TRANSCRIPT_CHARS,
  MODES,
  RESULT_KINDS,
  type CoachReply,
  type CoachRequest,
  type Quota,
} from '../../shared/types.ts';
import { extractJson, validateCoachResponse, wantedSkills, type Validated } from '../../shared/validate.ts';
import type { Provider } from './providers.ts';

// Counts tries. take() adds one and says whether it was allowed; refund() gives one back
// when the coach failed, so a learner never pays a try for our error.
export type Counter = {
  take(key: string, limit: number): Promise<{ allowed: boolean; used: number }>;
  refund(key: string): Promise<void>;
  peek(key: string): Promise<number>;
};

export type Deps = {
  provider: Provider;
  counter: Counter;
  dailyLimit?: number;
  // A cap across all devices, to stay inside the model's free allowance. 0 means no cap.
  globalDailyLimit?: number;
  today?: () => string;
  log?: (line: string) => void;
  // A signed-in account: tries are counted for the person, with their plan's limit,
  // instead of for the phone.
  who?: { key: string; limit: number };
};

const utcDay = () => new Date().toISOString().slice(0, 10);

export function parseRequest(body: unknown): CoachRequest | string {
  if (typeof body !== 'object' || body === null) return 'The request is not an object.';
  const b = body as Record<string, unknown>;
  if (typeof b.deviceId !== 'string' || !/^[A-Za-z0-9-]{16,64}$/.test(b.deviceId)) return 'deviceId is missing or malformed.';
  if (!MODES.includes(b.mode as CoachRequest['mode'])) return 'mode is unknown.';
  if (typeof b.transcript !== 'string' || b.transcript.trim().length < 3) return 'There is nothing to score yet.';
  if (b.transcript.length > MAX_TRANSCRIPT_CHARS) return 'The brief is too long.';
  if (!RESULT_KINDS.includes(b.resultKind as CoachRequest['resultKind'])) return 'resultKind is unknown.';
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
  const extraSkills = Array.isArray(b.extraSkills) ? CONV_IDS.filter((c) => (b.extraSkills as unknown[]).includes(c)) : [];
  return {
    deviceId: b.deviceId,
    mode: b.mode as CoachRequest['mode'],
    transcript: b.transcript.trim(),
    mission: text(b.mission, 400),
    resultKind: b.resultKind as CoachRequest['resultKind'],
    extraSkills,
    given: text(b.given, 600) || undefined,
    localeHint: text(b.localeHint, 20) || undefined,
  };
}

async function askOnce(provider: Provider, req: CoachRequest, system: string, user: string, strict: boolean): Promise<Validated> {
  const text = await provider.complete(system, user, req);
  return validateCoachResponse(extractJson(text), req.transcript, wantedSkills(req.mode, req.extraSkills), strict);
}

export async function coach(body: unknown, deps: Deps): Promise<{ status: number; reply: CoachReply }> {
  const limit = deps.who?.limit ?? deps.dailyLimit ?? DAILY_LIMIT;
  const day = (deps.today ?? utcDay)();
  const log = deps.log ?? (() => {});

  const req = parseRequest(body);
  if (typeof req === 'string') return { status: 400, reply: { ok: false, error: 'bad_request', message: req } };

  const deviceKey = `${day}:${deps.who?.key ?? req.deviceId}`;
  const globalKey = `${day}:all`;

  const taken = await deps.counter.take(deviceKey, limit);
  const quota: Quota = { used: Math.min(taken.used, limit), limit };
  if (!taken.allowed) {
    return { status: 429, reply: { ok: false, error: 'limit', message: `You have used all ${limit} tries for today. They come back tomorrow.`, quota } };
  }
  if (deps.globalDailyLimit) {
    const all = await deps.counter.take(globalKey, deps.globalDailyLimit);
    if (!all.allowed) {
      await deps.counter.refund(deviceKey);
      return {
        status: 503,
        reply: { ok: false, error: 'coach_unavailable', message: 'The coach is full for today. Your try was not counted. The lessons still work without it.', quota: { used: quota.used - 1, limit } },
      };
    }
  }

  const system = buildSystemPrompt(req);
  const user = buildUserPrompt(req);
  let out: Validated;
  try {
    try {
      out = await askOnce(deps.provider, req, system, user, true);
    } catch (first) {
      // One retry, telling the model what was not acceptable. The retry is checked less
      // strictly on quotes only: an unreal quote is removed rather than failing the round.
      const why = first instanceof Error ? first.message : 'unknown';
      log(`retry: ${why}`);
      const again = `${user}\n\nYour last reply was not accepted (${why}). Reply again with the JSON object only. Every quote must be copied exactly from the transcript.`;
      out = await askOnce(deps.provider, req, system, again, false);
    }
  } catch (second) {
    log(`failed: ${second instanceof Error ? second.message : 'unknown'}`);
    await deps.counter.refund(deviceKey);
    if (deps.globalDailyLimit) await deps.counter.refund(globalKey);
    return {
      status: 502,
      reply: { ok: false, error: 'coach_unavailable', message: 'The coach could not read that one. Your try was not counted. Please try once more.', quota: { used: quota.used - 1, limit } },
    };
  }

  return { status: 200, reply: { ok: true, coach: out.coach, quota, droppedQuotes: out.droppedQuotes } };
}

export async function quotaFor(deviceId: string, deps: Deps): Promise<Quota> {
  const limit = deps.who?.limit ?? deps.dailyLimit ?? DAILY_LIMIT;
  const used = await deps.counter.peek(`${(deps.today ?? utcDay)()}:${deps.who?.key ?? deviceId}`);
  return { used: Math.min(used, limit), limit };
}
