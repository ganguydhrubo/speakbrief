import { AiError, coachWith } from '../../shared/ai.ts';
import { call } from './api.ts';
import type { Lesson } from './content.ts';
import { localCoach, validateCoachResponse, wantedSkills, type Bundle, type CoachRequest, type CoachResponse, type Quota } from './core.ts';
import { dayOf } from './progress.ts';
import { aiKey, loadSecrets } from './secrets.ts';
import { getState, setState } from './store.ts';

// Where a round's coaching came from, so the screen can say so honestly.
//   phone     the engine on the phone scored it (the normal case; no network used)
//   own       the learner's own connected AI made the result and the score
//   live      the shared coach server made them (free practice only)
//   fallback  an AI was asked but could not answer, so the engine scored it
//   limit     today's shared tries are used up, so the engine scored it
//   ownFailed the learner's own AI refused the key or has no allowance left
export type Source = 'phone' | 'own' | 'live' | 'fallback' | 'limit' | 'ownFailed';

export type Coached = { coach: CoachResponse; source: Source; quota: Quota | null };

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

// The order of work:
//   1. A learner who connected their own AI gets every round from it.
//   2. Otherwise lessons are scored by the engine on the phone, with no network.
//   3. Otherwise a learner's own job (free practice) asks the shared coach if one is set up.
//   4. Whenever an AI cannot answer, the engine does the round, so nothing is ever lost.
export async function askCoach(req: Omit<CoachRequest, 'deviceId'>, l: Lesson | null): Promise<Coached> {
  const state = getState();
  const full: CoachRequest = { ...req, deviceId: state.deviceId };
  const onPhone = (source: Source, quota: Quota | null = null): Coached => ({ coach: localCoach(full, bundleOf(l)), source, quota });

  await loadSecrets();
  const key = aiKey();
  if (state.ai && key) {
    try {
      const out = await coachWith({ kind: state.ai.kind, baseUrl: state.ai.baseUrl, model: state.ai.model, key }, full);
      return { coach: out.coach, source: 'own', quota: null };
    } catch (e) {
      return onPhone(e instanceof AiError && [401, 402, 403, 429].includes(e.status) ? 'ownFailed' : 'fallback');
    }
  }

  if (l || !coachUrl()) return onPhone('phone');

  const reply = await call<{ coach: CoachResponse; quota: Quota }>('POST', '/coach', full, 20_000);
  if (reply.ok) {
    try {
      // The phone checks the reply again: it trusts no quote it cannot find in the transcript.
      const checked = validateCoachResponse(reply.coach, full.transcript, wantedSkills(full.mode, full.extraSkills), false);
      return { coach: checked.coach, source: 'live', quota: saveQuota(reply.quota) };
    } catch {
      return onPhone('fallback');
    }
  }
  if (reply.error === 'limit') return onPhone('limit', saveQuota((reply as { quota?: Quota }).quota));
  return onPhone('fallback');
}

// Shared tries left today, as last told by the server. Null when there is no shared coach.
export function triesLeft(): { left: number; limit: number } | null {
  const q = getState().quota;
  if (!coachUrl() || !q) return null;
  if (q.day !== dayOf(new Date())) return { left: q.limit, limit: q.limit };
  return { left: Math.max(0, q.limit - q.used), limit: q.limit };
}

export async function refreshQuota(): Promise<void> {
  if (!coachUrl()) return;
  const r = await call<{ quota: Quota }>('GET', `/quota?deviceId=${getState().deviceId}`, undefined, 8000);
  if (r.ok) saveQuota(r.quota);
}
