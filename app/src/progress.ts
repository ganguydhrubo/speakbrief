import { SKILL_IDS, type SkillId, type SkillScore } from '../../shared/types.ts';

// Everything the phone remembers. No name, no account, no audio.
export type Attempt = {
  missionId: string; // "free" for free practice
  day: string; // local date, YYYY-MM-DD
  first: number; // brief score of the first try, 0 to 100
  best: number; // brief score after trying again
};

export type Streak = {
  count: number;
  lastDay: string | null;
  // Rest days in hand. One covers a missed day so a single miss does not end a streak.
  rests: number;
  // True when a rest day was spent the last time the streak moved.
  usedRest: boolean;
};

export type Settings = {
  theme: 'system' | 'light' | 'dark';
  locale: string; // the language the phone listens in, e.g. "en-IN"
  reminder: { on: boolean; hour: number; minute: number };
  coachUrl: string;
};

export type State = {
  version: 1;
  deviceId: string;
  firstRunDone: boolean;
  setupDone: boolean;
  settings: Settings;
  attempts: Attempt[];
  // The last ten scores (0 to 3) for each skill, newest last.
  skills: Partial<Record<SkillId, number[]>>;
  streak: Streak;
  xp: number;
  quota: { used: number; limit: number; day: string } | null;
  // The signed-in account, as last told by the server. The session token itself is kept in
  // the phone's secure store, not here.
  account: { email: string; proUntil: number | null; proSource: string | null } | null;
  // The learner's own AI, if they connected one. The key is kept in the secure store.
  ai: { presetId: string; name: string; kind: 'openai' | 'anthropic' | 'gemini'; baseUrl: string; model: string; via: 'key' | 'openrouter' } | null;
  // Free practice rounds done today, for the free plan's daily allowance.
  freeRounds: { day: string; used: number };
  // True when the server says some lessons are for the paid plan. Off by default.
  paywall: boolean;
};

// What the free plan includes. Everything else needs the paid plan.
export const FREE_LEVEL = 1;
export const FREE_PRACTICE_PER_DAY = 1;

export function isPro(state: Pick<State, 'account'>, nowMs: number): boolean {
  return !!state.account && state.account.proUntil !== null && state.account.proUntil * 1000 > nowMs;
}

// A lesson is locked only when the paywall is on, the lesson is above the free level, and the
// account has no paid time.
export function isLocked(state: Pick<State, 'account' | 'paywall'>, level: number, nowMs: number): boolean {
  return state.paywall && level > FREE_LEVEL && !isPro(state, nowMs);
}

export function freePracticeLeft(state: Pick<State, 'freeRounds' | 'account' | 'paywall'>, today: string, nowMs: number): number | null {
  if (!state.paywall || isPro(state, nowMs)) return null; // no limit
  return Math.max(0, FREE_PRACTICE_PER_DAY - (state.freeRounds.day === today ? state.freeRounds.used : 0));
}

export const MAX_RESTS = 2;
export const REST_EVERY = 5;
const KEEP = 10;

export function freshState(deviceId: string, locale: string, coachUrl = ''): State {
  return {
    version: 1,
    deviceId,
    firstRunDone: false,
    setupDone: false,
    settings: { theme: 'system', locale, reminder: { on: false, hour: 19, minute: 0 }, coachUrl },
    attempts: [],
    skills: {},
    streak: { count: 0, lastDay: null, rests: 0, usedRest: false },
    xp: 0,
    quota: null,
    account: null,
    ai: null,
    freeRounds: { day: '', used: 0 },
    paywall: false,
  };
}

export function dayOf(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function daysBetween(a: string, b: string): number {
  const t = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86_400_000);
}

// One finished round on a day keeps the streak. One missed day is covered by a rest day if
// there is one in hand; otherwise the streak starts again at 1.
export function bumpStreak(s: Streak, today: string): Streak {
  if (s.lastDay === today) return { ...s, usedRest: false };
  const gap = s.lastDay === null ? Infinity : daysBetween(s.lastDay, today);
  let count: number;
  let rests = s.rests;
  let usedRest = false;
  if (gap === 1) count = s.count + 1;
  else if (gap === 2 && rests > 0) {
    count = s.count + 1;
    rests--;
    usedRest = true;
  } else count = 1;
  if (count > 1 && count % REST_EVERY === 0 && rests < MAX_RESTS) rests++;
  return { count, lastDay: today, rests, usedRest };
}

// What to show today: a streak that has lapsed reads as 0 before the learner practises again,
// unless a rest day can still save it.
export function liveStreak(s: Streak, today: string): { count: number; safe: boolean; atRisk: boolean } {
  if (s.lastDay === null) return { count: 0, safe: false, atRisk: false };
  const gap = daysBetween(s.lastDay, today);
  if (gap <= 0) return { count: s.count, safe: true, atRisk: false };
  if (gap === 1) return { count: s.count, safe: false, atRisk: false };
  if (gap === 2 && s.rests > 0) return { count: s.count, safe: false, atRisk: true };
  return { count: 0, safe: false, atRisk: false };
}

export function addScores(skills: State['skills'], scores: SkillScore[]): State['skills'] {
  const next = { ...skills };
  for (const s of scores) next[s.skill] = [...(next[s.skill] ?? []), s.score].slice(-KEEP);
  return next;
}

// 0 to 1 for each of the fourteen skills, or null where there is nothing yet.
export function skillLevels(skills: State['skills']): { skill: SkillId; level: number | null; tries: number }[] {
  return SKILL_IDS.map((skill) => {
    const v = skills[skill] ?? [];
    return { skill, level: v.length ? v.reduce((a, b) => a + b, 0) / (v.length * 3) : null, tries: v.length };
  });
}

export function weekScore(attempts: Attempt[], today: string): { score: number | null; rounds: number; lastWeek: number | null } {
  const inSpan = (from: number, to: number) => attempts.filter((a) => {
    const g = daysBetween(a.day, today);
    return g >= from && g <= to;
  });
  const avg = (list: Attempt[]) => (list.length ? Math.round(list.reduce((n, a) => n + a.best, 0) / list.length) : null);
  const now = inSpan(0, 6);
  return { score: avg(now), rounds: now.length, lastWeek: avg(inSpan(7, 13)) };
}

export function bestFor(attempts: Attempt[], missionId: string): number | null {
  const mine = attempts.filter((a) => a.missionId === missionId);
  return mine.length ? Math.max(...mine.map((a) => a.best)) : null;
}

export function xpFor(first: number, best: number): number {
  // Showing up earns 10; the score earns up to 20; improving on the first try earns up to 10.
  return 10 + Math.round(best / 5) + Math.min(10, Math.max(0, Math.round((best - first) / 5)));
}

export function finishRound(state: State, a: Attempt, scores: SkillScore[]): State {
  const free = a.missionId === 'free';
  return {
    ...state,
    freeRounds: free ? { day: a.day, used: (state.freeRounds.day === a.day ? state.freeRounds.used : 0) + 1 } : state.freeRounds,
    attempts: [...state.attempts, a].slice(-400),
    skills: addScores(state.skills, scores),
    streak: bumpStreak(state.streak, a.day),
    xp: state.xp + xpFor(a.first, a.best),
  };
}

// Today's drill: the first lesson not yet done, taking the tracks in turn by date so the week
// has variety; when everything is done, the lesson with the lowest best score.
export function pickDrill(missions: { id: string; track: string; level: number }[], attempts: Attempt[], today: string): string {
  const done = new Set(attempts.map((a) => a.missionId));
  const tracks = [...new Set(missions.map((m) => m.track))];
  const dayNumber = Math.abs(daysBetween('2026-01-01', today));
  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[(dayNumber + i) % tracks.length];
    const next = missions.find((m) => m.track === track && !done.has(m.id));
    if (next) return next.id;
  }
  return [...missions].sort((a, b) => (bestFor(attempts, a.id) ?? 0) - (bestFor(attempts, b.id) ?? 0))[0].id;
}
