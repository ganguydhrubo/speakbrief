import {
  NOT_SAID,
  PART_IDS,
  type CoachRequest,
  type CoachResponse,
  type PartId,
  type Result,
  type Score,
  type SkillId,
  type SkillScore,
} from './types.ts';
import { weakest } from './score.ts';
import { cleanForDisplay } from './text.ts';
import { wantedSkills } from './validate.ts';
import { evidence, predictParts } from './engine.ts';
import { CUES, pieceAround, readPart, ruleReads, type PartRead } from './rules.ts';

export { ruleReads };

// A small rule-based coach that runs on the phone with no network and no AI.
// It looks for the words people use when they say each part of a brief. It is rough: it is the
// stand-in until the server has a key, and the fallback when the network is down. It only ever
// quotes by cutting a piece out of the transcript, so it cannot invent a quote.

function readOrder(transcript: string, partsSaid: number): Score {
  const words = transcript.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  if (words.length < 15) return 1;
  // Going round in circles shows up as the same three words in a row said again.
  const seen = new Set<string>();
  let repeats = 0;
  for (let i = 0; i + 2 < words.length; i++) {
    const g = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
    if (seen.has(g)) repeats++;
    seen.add(g);
  }
  if (repeats / Math.max(1, words.length - 2) > 0.08) return 1;
  return partsSaid >= 5 ? 3 : 2;
}

const PART_NAMES: Record<PartId, string> = {
  goal: 'goal',
  context: 'context',
  reader: 'reader',
  output: 'output',
  limits: 'limits',
  example: 'example',
  done: 'done check',
  order: 'order',
};

const REASONS: Record<PartId, [string, string, string, string]> = {
  goal: ['You did not say what you want.', 'You named the thing, not what it is about.', 'The AI knows what to make.', 'You said what you want and why.'],
  context: ['The AI knows nothing about your situation.', 'One fact, but the AI must still guess the rest.', 'The situation is clear.', 'The AI has the situation and the material.'],
  reader: ['You did not say who this is for.', 'The reader is only hinted at.', 'You named the reader.', 'You named the reader and what they care about.'],
  output: ['You did not say what form you want.', 'You named the form, not the size or shape.', 'Form and size are clear.', 'Form, size and shape are all clear.'],
  limits: ['No limits, so the AI will pick its own.', 'One loose limit.', 'Your limits are clear.', 'Clear limits, with what to leave out.'],
  example: ['No sample of what good looks like.', 'A loose pointer to a style.', 'You pointed to a sample.', 'You showed what good looks like.'],
  done: ['You did not say how you will judge it.', 'A loose wish, not a check.', 'One clear check.', 'A check someone could test.'],
  order: ['Hard to follow.', 'Too little said to have an order yet.', 'Mostly in a clear order.', 'One clear line from start to finish.'],
};

const TIPS: Record<PartId, string> = {
  goal: 'Start with what you want and why, in one sentence.',
  context: 'Add what the AI must know: who you are and the facts to use.',
  reader: 'Say who it is for and what they care about.',
  output: 'Say the form and the size, such as "five slides" or "a short email".',
  limits: 'Add one limit: a deadline, a tone, or something to leave out.',
  example: 'Point to a sample: "like last month\'s report" or "not like a textbook".',
  done: 'Say how you will judge it: "it is right if my manager can read it in two minutes".',
  order: 'Say it in one line: goal, context, reader, output, limits.',
};

// Spot the mistake, with no network: did the learner say the words that name the planted fault?
function readCheck(transcript: string, keywords: string[]): SkillScore {
  const lower = transcript.toLowerCase();
  const hits = keywords.filter((k) => lower.includes(k.toLowerCase()));
  if (hits.length === 0) {
    return { skill: 'check', score: 0, reason: 'The fault is still hiding. Look at the numbers and what was asked for.', quote: NOT_SAID };
  }
  const at = lower.indexOf(hits[0].toLowerCase());
  const score: Score = hits.length >= 2 ? 3 : 2;
  return { skill: 'check', score, reason: score === 3 ? 'You named the fault and showed why.' : 'You named the fault. Say what should be there too.', quote: pieceAround(transcript, at, hits[0].length) };
}

// The AI asks back, with no network: exact answers carry numbers, dates and names, and stay short.
function readAnswers(transcript: string): SkillScore {
  const words = transcript.trim().split(/s+/).filter(Boolean);
  const exact = transcript.match(/d+|[०-९]+|[০-৯]+|(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/giu) ?? [];
  if (words.length < 3) return { skill: 'answers', score: 0, reason: 'There is no answer yet.', quote: NOT_SAID };
  const first = exact[0] ? transcript.indexOf(exact[0]) : 0;
  const quote = pieceAround(transcript, first, exact[0]?.length ?? 1);
  if (exact.length >= 3 && words.length <= 60) return { skill: 'answers', score: 3, reason: 'Short answers with exact details.', quote };
  if (exact.length >= 1) return { skill: 'answers', score: 2, reason: 'Clear, and one or two answers could be more exact.', quote };
  return { skill: 'answers', score: 1, reason: 'The AI still has to guess. Answer with a number, a date or a name.', quote };
}

export type Bundle = { weak: Result; strong: Result; modelBrief: string; faultKeywords?: string[] };

const ADD: Record<Exclude<PartId, 'order'>, string> = {
  goal: '[add: what you want, and why]',
  context: '[add: the facts the AI must use]',
  reader: '[add: who this is for and what they care about]',
  output: '[add: the form and the size, such as "five slides"]',
  limits: '[add: a deadline, a tone, or what to leave out]',
  example: '[add: a sample of what good looks like]',
  done: '[add: how you will judge it, such as "it is right if ..."]',
};

const GUESS: Record<Exclude<PartId, 'order'>, string> = {
  goal: 'It is not told clearly what you want, so it will pick the most common request that fits your words.',
  context: 'It has none of your facts, so it will leave blanks or make details up.',
  reader: 'It does not know who will read this, so it will write for nobody in particular.',
  output: 'It is not told the form or the size, so it will choose its own, often too long.',
  limits: 'It has no limits, so it will pick its own tone and may include things you do not want.',
  example: 'It has no sample to follow, so it will use the most generic style.',
  done: 'It does not know how you will judge the result, so it cannot check its own work.',
};

const BRIEF_ORDER = ['goal', 'context', 'reader', 'output', 'limits', 'example', 'done'] as const;
// When a sentence could belong to several parts, the most particular part claims it.
const CLAIM_ORDER = ['done', 'example', 'limits', 'reader', 'output', 'context', 'goal'] as const;

// A clean, ready-to-paste brief built from the learner's own sentences: put in the order a
// good brief follows, with a clear blank for each part that was not said. Nothing is invented.
export function composeBrief(transcript: string, locale = 'en'): string {
  const clean = cleanForDisplay(transcript, locale);
  const sentences = clean.split(/(?<=[.!?\u0964])\s+/).map((s) => s.trim()).filter(Boolean);
  const buckets = new Map<string, string[]>();
  let last: string = 'goal';
  for (const s of sentences) {
    // The sentence that asks for the thing opens the brief, whatever else it mentions.
    const asks = !buckets.has('goal') && CUES.goal.some((cue) => cue.group === 'ask' && cue.re.test(s));
    const owner = asks ? 'goal' : (CLAIM_ORDER.find((p) => CUES[p].some((cue) => cue.group !== 'loose' && cue.re.test(s))) ?? last);
    buckets.set(owner, [...(buckets.get(owner) ?? []), /[.!?\u0964]$/.test(s) ? s : `${s}.`]);
    last = owner;
  }
  const out: string[] = [];
  for (const p of BRIEF_ORDER) {
    const said = buckets.get(p);
    if (said) out.push(...said);
    else if (readPart(p, transcript).score === 0) out.push(ADD[p]);
  }
  return out.join(' ');
}

// With no model to make a result, the engine shows the next best thing: what an AI would be
// forced to guess from these words.
export function guessResult(scores: SkillScore[]): Result {
  const gaps = scores.filter((s) => s.skill !== 'order' && s.score <= 1 && s.skill in GUESS);
  if (gaps.length === 0) {
    return { kind: 'doc', title: 'Nothing left to guess', sections: [{ heading: 'Ready to paste', body: 'Your brief covers every part. An AI can start without asking you anything.' }] };
  }
  return {
    kind: 'doc',
    title: 'What an AI would have to guess',
    sections: gaps.slice(0, 4).map((s) => ({ heading: PART_NAMES[s.skill as PartId][0].toUpperCase() + PART_NAMES[s.skill as PartId].slice(1), body: GUESS[s.skill as Exclude<PartId, 'order'>] })),
  };
}

const OFFLINE_RESULT: Result = {
  kind: 'doc',
  title: 'No result yet',
  sections: [{ heading: 'Scored on your phone', body: 'The result needs a network. Your brief was scored on your phone, so you can still see which parts are missing.' }],
};

export function localCoach(req: CoachRequest, bundle?: Bundle): CoachResponse {
  const transcript = req.transcript;
  const wanted = wantedSkills(req.mode, req.extraSkills);
  const reads = new Map<PartId, PartRead>();
  const seen = ruleReads(transcript);
  const predicted = predictParts(transcript, seen);
  for (const p of PART_IDS) {
    if (p === 'order') continue;
    const rule = readPart(p, transcript);
    const score = predicted[p];
    const quote = score === 0 ? NOT_SAID : rule.quote !== NOT_SAID ? rule.quote : (evidence(transcript, p, score) ?? '');
    reads.set(p, { score, quote, groups: rule.groups });
  }
  const partsSaid = [...reads.values()].filter((r) => r.score > 0).length;
  const order = readOrder(transcript, partsSaid);

  const scores: SkillScore[] = wanted.map((id): SkillScore => {
    if (id === 'order') return { skill: id, score: order, reason: REASONS.order[order], quote: order === 0 ? NOT_SAID : '' };
    const r = reads.get(id as PartId);
    if (r) return { skill: id, score: r.score, reason: REASONS[id as PartId][r.score], quote: r.quote };
    if (id === 'check') return readCheck(transcript, bundle?.faultKeywords ?? []);
    if (id === 'answers') return readAnswers(transcript);
    // The other conversation skills need a model to judge; offline they are left unscored.
    return { skill: id, score: 0, reason: 'This skill is scored when the live coach is connected.', quote: NOT_SAID };
  });

  const partScores = scores.filter((s) => (PART_IDS as readonly string[]).includes(s.skill));
  const missing = weakest(partScores, 3);
  const best = [...partScores].sort((a, b) => b.score - a.score)[0];
  const total = partScores.reduce((n, s) => n + s.score, 0);
  const own = scores.filter((s) => !(PART_IDS as readonly string[]).includes(s.skill));
  // With parts, a brief past the half-way mark gets the strong sample; a Spot or Ask-back round
  // gets it when its own skill reached 2.
  const strongEnough = partScores.length > 0 ? total >= 14 : own.some((s) => s.score >= 2);
  const fixes = missing.slice(0, 2).map((skill: SkillId) => ({ skill, tip: TIPS[skill as PartId] }));

  if (partScores.length === 0) {
    // A Spot or Ask-back round: one skill, and its own reason is the advice.
    const s = own[0];
    const tip = s?.skill === 'check' ? 'Name the fault, say why it is a fault, and say what should be there.' : 'Give each answer in one short sentence with the exact number, date or name.';
    return {
      language: (req.localeHint ?? 'en').slice(0, 2).toLowerCase(),
      safe: true,
      result: bundle ? (strongEnough ? bundle.strong : bundle.weak) : OFFLINE_RESULT,
      scores,
      missing: s && s.score < 2 ? [s.skill] : [],
      didWell: s && s.score >= 2 ? 'You were exact, and that saves the AI from guessing.' : 'You made a start, and that is the hard part.',
      fixes: s && s.score < 3 ? [{ skill: s.skill, tip }] : [],
      betterBrief: bundle?.modelBrief ?? transcript,
      takeaway: s?.skill === 'check' ? 'Name the fault and say what should be there.' : 'Answer with a number, a date or a name.',
    };
  }

  return {
    language: (req.localeHint ?? 'en').slice(0, 2).toLowerCase(),
    safe: true,
    result: bundle ? (strongEnough ? bundle.strong : bundle.weak) : guessResult(scores),
    scores,
    missing,
    didWell: best && best.score > 0 ? `Your ${PART_NAMES[best.skill as PartId]} came through clearly.` : 'You made a start, and that is the hard part.',
    fixes,
    betterBrief: bundle?.modelBrief ?? composeBrief(transcript, req.localeHint),
    takeaway: missing.length > 0 ? `Next time, add the ${PART_NAMES[missing[0] as PartId]}.` : 'All the parts are there. Now make each one exact.',
  };
}
