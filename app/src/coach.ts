import { localCoach, validateCoachResponse, wantedSkills, type Bundle, type CoachReply, type CoachRequest, type CoachResponse, type Quota } from './core.ts';
import type { Lesson } from './content.ts';
import { getState, setState } from './store.ts';
import { dayOf } from './progress.ts';

// Where a round's coaching came from, so the screen can say so honestly.
//   live   the AI made the result from the learner's own words
//   phone  no live coach is set up: scored on the phone, result is the lesson's sample
//   fallback  the live coach could not be reached this time: scored on the phone
//   limit  today's tries are used up: scored on the phone
export type Source = 'live' | 'phone' | 'fallback' | 'limit';

export type Coached = { coach: CoachResponse; source: Source; quota: Quota | null };

const TIMEOUT_MS = 20_000;

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: stop.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function coachUrl(): string {
  return getState().settings.coachUrl.trim().replace(/\/+$/, '');
}

function bundleOf(l: Lesson | null): Bundle | undefined {
  return l ? { weak: l.weakResult, strong: l.strongResult, modelBrief: l.modelBrief, faultKeywords: l.faultKeywords } : undefined;
}

function saveQuota(q: Quota | undefined): Quota | null {
  if (!q) return null;
  setState((s) => ({ ...s, quota: { ...q, day: dayOf(new Date()) } }));
  return q;
}

export async function askCoach(req: Omit<CoachRequest, 'deviceId'>, l: Lesson | null): Promise<Coached> {
  const state = getState();
  const full: CoachRequest = { ...req, deviceId: state.deviceId };
  const onPhone = (source: Source, quota: Quota | null = null): Coached => ({ coach: localCoach(full, bundleOf(l)), source, quota });

  // Lessons are scored by the engine on the phone, with no network. Only the learner's own
  // job (free practice) asks the shared coach, and only when one is set up.
  const url = coachUrl();
  if (l || !url) return onPhone('phone');

  try {
    const res = await fetchWithTimeout(`${url}/coach`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(full),
    }, TIMEOUT_MS);
    const reply = (await res.json()) as CoachReply;
    if (reply.ok) {
      // The phone checks the reply again: it trusts no quote it cannot find in the transcript.
      const checked = validateCoachResponse(reply.coach, full.transcript, wantedSkills(full.mode, full.extraSkills), false);
      return { coach: checked.coach, source: 'live', quota: saveQuota(reply.quota) };
    }
    if (reply.error === 'limit') return onPhone('limit', saveQuota(reply.quota));
    return onPhone('fallback', saveQuota(reply.quota));
  } catch {
    return onPhone('fallback');
  }
}

// Tries left today, as last told by the server. Null when there is no live coach or no word yet.
export function triesLeft(): { left: number; limit: number } | null {
  const q = getState().quota;
  if (!coachUrl() || !q) return null;
  if (q.day !== dayOf(new Date())) return { left: q.limit, limit: q.limit };
  return { left: Math.max(0, q.limit - q.used), limit: q.limit };
}

export async function refreshQuota(): Promise<void> {
  const url = coachUrl();
  if (!url) return;
  try {
    const res = await fetchWithTimeout(`${url}/quota?deviceId=${getState().deviceId}`, {}, 8000);
    const body = (await res.json()) as { ok: boolean; quota?: Quota };
    if (body.ok) saveQuota(body.quota);
  } catch {
    // Offline is fine; the last known number stays.
  }
}
