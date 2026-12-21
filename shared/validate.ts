import {
  CONV_IDS,
  NOT_SAID,
  PART_IDS,
  RESULT_KINDS,
  SCREEN_ELEMENT_TYPES,
  SKILL_IDS,
  type CoachResponse,
  type ConvId,
  type Fix,
  type Mode,
  type Result,
  type ResultKind,
  type Score,
  type SkillId,
  type SkillScore,
} from './types.ts';
import { isNotSaid, recoverQuote } from './text.ts';

export class ShapeError extends Error {}

function fail(msg: string): never {
  throw new ShapeError(msg);
}

function obj(v: unknown, at: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(`${at}: expected an object`);
  return v as Record<string, unknown>;
}

function str(v: unknown, at: string, max = 4000, allowEmpty = false): string {
  if (typeof v !== 'string') fail(`${at}: expected text`);
  const s = v.trim();
  if (!allowEmpty && s === '') fail(`${at}: empty`);
  if (s.length > max) fail(`${at}: too long`);
  return s;
}

function arr(v: unknown, at: string, min: number, max: number): unknown[] {
  if (!Array.isArray(v)) fail(`${at}: expected a list`);
  if (v.length < min || v.length > max) fail(`${at}: expected ${min} to ${max} items, got ${v.length}`);
  return v;
}

function strs(v: unknown, at: string, min: number, max: number, maxLen = 400): string[] {
  return arr(v, at, min, max).map((x, i) => str(x, `${at}[${i}]`, maxLen));
}

export function parseResult(v: unknown, at = 'result'): Result {
  const r = obj(v, at);
  const kind = r.kind as ResultKind;
  if (!RESULT_KINDS.includes(kind)) fail(`${at}.kind: unknown kind`);
  switch (kind) {
    case 'slides':
      return {
        kind,
        title: str(r.title, `${at}.title`, 200),
        slides: arr(r.slides, `${at}.slides`, 1, 12).map((s, i) => {
          const o = obj(s, `${at}.slides[${i}]`);
          return {
            title: str(o.title, `${at}.slides[${i}].title`, 200),
            bullets: strs(o.bullets, `${at}.slides[${i}].bullets`, 0, 8),
          };
        }),
      };
    case 'table': {
      const columns = strs(r.columns, `${at}.columns`, 1, 8, 80);
      const rows = arr(r.rows, `${at}.rows`, 1, 20).map((row, i) => {
        const cells = arr(row, `${at}.rows[${i}]`, columns.length, columns.length);
        return cells.map((c, j) => str(typeof c === 'number' ? String(c) : c, `${at}.rows[${i}][${j}]`, 200, true));
      });
      return { kind, title: str(r.title, `${at}.title`, 200), columns, rows };
    }
    case 'email':
      return { kind, subject: str(r.subject, `${at}.subject`, 200), body: str(r.body, `${at}.body`, 3000) };
    case 'screen':
      return {
        kind,
        title: str(r.title, `${at}.title`, 200),
        elements: arr(r.elements, `${at}.elements`, 1, 14).map((e, i) => {
          const o = obj(e, `${at}.elements[${i}]`);
          const type = o.type as (typeof SCREEN_ELEMENT_TYPES)[number];
          if (!SCREEN_ELEMENT_TYPES.includes(type)) fail(`${at}.elements[${i}].type: unknown type`);
          return { type, label: str(o.label, `${at}.elements[${i}].label`, 200) };
        }),
      };
    case 'agents':
      return {
        kind,
        title: str(r.title, `${at}.title`, 200),
        agents: arr(r.agents, `${at}.agents`, 1, 8).map((a, i) => {
          const o = obj(a, `${at}.agents[${i}]`);
          return {
            role: str(o.role, `${at}.agents[${i}].role`, 120),
            does: str(o.does, `${at}.agents[${i}].does`, 400),
            handsTo: str(o.handsTo, `${at}.agents[${i}].handsTo`, 200, true),
          };
        }),
        approvals: strs(r.approvals, `${at}.approvals`, 0, 6),
        stopWhen: str(r.stopWhen, `${at}.stopWhen`, 400, true),
      };
    case 'doc':
      return {
        kind,
        title: str(r.title, `${at}.title`, 200),
        sections: arr(r.sections, `${at}.sections`, 1, 8).map((s, i) => {
          const o = obj(s, `${at}.sections[${i}]`);
          return {
            heading: str(o.heading, `${at}.sections[${i}].heading`, 200),
            body: str(o.body, `${at}.sections[${i}].body`, 1500),
          };
        }),
      };
    case 'plan':
      return {
        kind,
        title: str(r.title, `${at}.title`, 200),
        steps: arr(r.steps, `${at}.steps`, 1, 14).map((s, i) => {
          const o = obj(s, `${at}.steps[${i}]`);
          return {
            when: str(o.when, `${at}.steps[${i}].when`, 120, true),
            what: str(o.what, `${at}.steps[${i}].what`, 400),
          };
        }),
      };
  }
}

function parseScore(v: unknown, at: string): SkillScore {
  const o = obj(v, at);
  const skill = o.skill as SkillId;
  if (!SKILL_IDS.includes(skill)) fail(`${at}.skill: unknown skill`);
  const n = o.score;
  if (n !== 0 && n !== 1 && n !== 2 && n !== 3) fail(`${at}.score: must be 0, 1, 2 or 3`);
  return {
    skill,
    score: n as Score,
    reason: str(o.reason, `${at}.reason`, 300),
    quote: str(o.quote ?? NOT_SAID, `${at}.quote`, 600, true) || NOT_SAID,
  };
}

export type Validated = { coach: CoachResponse; droppedQuotes: number };

// Which skills a round is scored on. Ask-back and Spot rounds are about one conversation
// skill; every other round scores the eight parts plus any extra skills the mission names.
export function wantedSkills(mode: Mode, extraSkills: ConvId[]): SkillId[] {
  const extras = CONV_IDS.filter((c) => extraSkills.includes(c));
  if (mode === 'askback') return extras.includes('answers') ? extras : ['answers', ...extras];
  if (mode === 'spot') return extras.includes('check') ? extras : [...extras, 'check'];
  return [...PART_IDS, ...extras];
}

// Checks the model's JSON against the shape the app needs, and makes the quote rule true by
// construction: a quote that is not an exact piece of the transcript never leaves this function.
//
// strict (first try): a score above 0 resting on a quote the learner never said is a failure,
// so the caller asks the model again. Not strict (the retry): the score is kept but the quote is
// shown as empty, which the app draws as no quote at all.
export function validateCoachResponse(
  raw: unknown,
  transcript: string,
  wanted: SkillId[] = [...PART_IDS],
  strict = true,
): Validated {
  const r = obj(raw, 'response');

  const parsed = arr(r.scores, 'scores', wanted.length, SKILL_IDS.length).map((s, i) => parseScore(s, `scores[${i}]`));
  const bySkill = new Map<SkillId, SkillScore>();
  for (const s of parsed) {
    if (bySkill.has(s.skill)) fail(`scores: ${s.skill} appears twice`);
    bySkill.set(s.skill, s);
  }

  let droppedQuotes = 0;
  const scores: SkillScore[] = wanted.map((id) => {
    const s = bySkill.get(id) ?? fail(`scores: ${id} is missing`);
    if (isNotSaid(s.quote)) return { ...s, quote: NOT_SAID };
    const real = recoverQuote(s.quote, transcript);
    if (real === null) {
      droppedQuotes++;
      return { ...s, quote: NOT_SAID };
    }
    return { ...s, quote: real };
  }).map((s) => {
    // A part with no words of the learner's behind it cannot score above 0, except Order,
    // which is about the whole brief and may have no single quote.
    if (s.quote !== NOT_SAID || s.score === 0) return s;
    if (s.skill !== 'order' && strict) fail(`scores: ${s.skill} scored ${s.score} with no real quote`);
    return { ...s, quote: '' };
  });

  const missing = arr(r.missing, 'missing', 0, 3).map((m, i) => {
    if (!wanted.includes(m as SkillId)) fail(`missing[${i}]: unknown skill`);
    return m as SkillId;
  });

  const fixes: Fix[] = arr(r.fixes, 'fixes', 0, 2).map((f, i) => {
    const o = obj(f, `fixes[${i}]`);
    if (!wanted.includes(o.skill as SkillId)) fail(`fixes[${i}].skill: unknown skill`);
    return { skill: o.skill as SkillId, tip: str(o.tip, `fixes[${i}].tip`, 300) };
  });

  const coach: CoachResponse = {
    language: str(r.language, 'language', 20),
    safe: r.safe !== false,
    result: parseResult(r.result),
    scores,
    missing,
    didWell: str(r.didWell, 'didWell', 300),
    fixes,
    betterBrief: str(r.betterBrief, 'betterBrief', 2000),
    takeaway: str(r.takeaway, 'takeaway', 240),
  };

  // The coach never uses the word "wrong" in what it says to the learner.
  const spoken = [coach.didWell, coach.takeaway, ...coach.fixes.map((f) => f.tip), ...coach.scores.map((s) => s.reason)];
  if (spoken.some((t) => /\bwrong\b/i.test(t))) fail('tone: the coach said "wrong"');

  return { coach, droppedQuotes };
}

// Pulls the first JSON object out of a model reply, tolerating code fences and stray text.
export function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) fail('no JSON object in the reply');
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    fail('the reply is not valid JSON');
  }
}
