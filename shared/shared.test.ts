import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanForDisplay, quoteIsVerbatim, recoverQuote } from './text.ts';
import { ShapeError, extractJson, validateCoachResponse, wantedSkills } from './validate.ts';
import { briefScore, levelFor, weakest } from './score.ts';
import { localCoach } from './localCoach.ts';
import { buildSystemPrompt, buildUserPrompt } from './prompt.ts';
import { NOT_SAID, PART_IDS, type CoachRequest, type SkillScore } from './types.ts';

const T = 'I need a five slide update on last month\'s sales for my manager by 4 pm. Um, keep it  simple.';

function raw(over: Record<string, unknown> = {}, scoreOver: Record<string, unknown>[] = []) {
  const scores = PART_IDS.map((skill) => ({ skill, score: 0, reason: 'Not said.', quote: NOT_SAID }));
  for (const s of scoreOver) Object.assign(scores.find((x) => x.skill === s.skill)!, s);
  return {
    language: 'en',
    safe: true,
    result: { kind: 'slides', title: 'Sales', slides: [{ title: 'Sales', bullets: ['Up'] }] },
    scores,
    missing: ['context', 'example'],
    didWell: 'You named the reader.',
    fixes: [{ skill: 'context', tip: 'Add the numbers.' }],
    betterBrief: 'I need five slides.',
    takeaway: 'Name the reader.',
    ...over,
  };
}

test('a quote is accepted only when it is an exact piece of the transcript', () => {
  assert.equal(quoteIsVerbatim('for my manager by 4 pm', T), true);
  assert.equal(quoteIsVerbatim('"For my manager by 4 pm."', T), true); // capitals and edge marks forgiven
  assert.equal(quoteIsVerbatim('keep it simple', T), true); // doubled space forgiven
  assert.equal(quoteIsVerbatim('for my boss by 4 pm', T), false); // one changed word
  assert.equal(quoteIsVerbatim('five slide update for my manager', T), false); // two pieces joined
  assert.equal(quoteIsVerbatim('a', T), false);
});

test('a recovered quote is cut from the transcript itself', () => {
  assert.equal(recoverQuote('KEEP IT SIMPLE', T), 'keep it  simple');
  assert.equal(recoverQuote('i need a five slide update', T), 'I need a five slide update');
  assert.equal(recoverQuote('keep it short', T), null);
  const hi = 'मुझे पिछले महीने की बिक्री पर पाँच स्लाइड चाहिए, मैनेजर के लिए।';
  assert.equal(recoverQuote('मैनेजर के लिए', hi), 'मैनेजर के लिए');
  assert.equal(recoverQuote('बॉस के लिए', hi), null);
  const bn = 'আমার ম্যানেজারের জন্য গত মাসের বিক্রির পাঁচটি স্লাইড চাই।';
  assert.equal(recoverQuote('গত মাসের বিক্রির', bn), 'গত মাসের বিক্রির');
});

test('the coach reply is validated and real quotes are kept as the learner said them', () => {
  const v = validateCoachResponse(raw({}, [{ skill: 'reader', score: 2, reason: 'Named.', quote: 'FOR MY MANAGER' }]), T);
  assert.equal(v.droppedQuotes, 0);
  assert.equal(v.coach.scores.find((s) => s.skill === 'reader')!.quote, 'for my manager');
  assert.equal(v.coach.scores.length, 8);
});

test('an invented quote never gets through', () => {
  const bad = raw({}, [{ skill: 'reader', score: 2, reason: 'Named.', quote: 'for the sales director' }]);
  // First try: the reply is refused, so the server asks again.
  assert.throws(() => validateCoachResponse(bad, T), ShapeError);
  // Retry: the score stays, the invented quote is gone.
  const v = validateCoachResponse(bad, T, [...PART_IDS], false);
  assert.equal(v.droppedQuotes, 1);
  assert.equal(v.coach.scores.find((s) => s.skill === 'reader')!.quote, '');
  for (const s of v.coach.scores) {
    assert.ok(s.quote === '' || s.quote === NOT_SAID || T.includes(s.quote), `quote not from transcript: ${s.quote}`);
  }
});

test('bad shapes are refused', () => {
  assert.throws(() => validateCoachResponse(raw({ scores: [] }), T), ShapeError);
  assert.throws(() => validateCoachResponse(raw({ fixes: [1, 2, 3].map(() => ({ skill: 'goal', tip: 'x' })) }), T), /fixes/);
  assert.throws(() => validateCoachResponse(raw({ result: { kind: 'video' } }), T), /kind/);
  assert.throws(() => validateCoachResponse(raw({ didWell: 'That was wrong.' }), T), /tone/);
  assert.throws(() => validateCoachResponse(raw({}, [{ skill: 'goal', score: 4 }]), T), /score/);
  assert.throws(() => validateCoachResponse(raw({ result: { kind: 'table', title: 't', columns: ['a', 'b'], rows: [['1']] } }), T), /rows/);
});

test('JSON is pulled out of a fenced or chatty reply', () => {
  assert.deepEqual(extractJson('Sure!\n```json\n{"a":1}\n```'), { a: 1 });
  assert.throws(() => extractJson('no json here'), ShapeError);
  assert.throws(() => extractJson('{"a":'), ShapeError);
});

test('ask-back and spot rounds score their own skill', () => {
  assert.deepEqual(wantedSkills('askback', []), ['answers']);
  assert.deepEqual(wantedSkills('spot', []), ['check']);
  assert.deepEqual(wantedSkills('mission', ['team']), [...PART_IDS, 'team']);
});

test('fillers are cleaned for display only', () => {
  assert.equal(cleanForDisplay('um I I want, uh, a report you know for the the team'), 'I want, a report for the team');
  assert.equal(cleanForDisplay('मुझे मुझे रिपोर्ट चाहिए', 'hi-IN'), 'मुझे रिपोर्ट चाहिए');
});

test('length earns nothing: a short full brief beats a long loose one', () => {
  const req = (transcript: string): CoachRequest => ({ deviceId: 'd', mode: 'mission', transcript, mission: '', resultKind: 'slides', extraSkills: [] });
  const short = localCoach(req('I need five slides on last month\'s sales for my manager, who only cares about the total. We sold 420 units. No jargon, by 4 pm. It is right if she can read it in two minutes.'));
  const long = localCoach(req('So I was thinking that maybe we could do some kind of thing about the sales and stuff because you know it has been a while and people keep asking about it and I think it would be really nice to have something that looks good and feels good and everybody likes it and it would be great and I want it to be really really good and nice'));
  assert.ok(briefScore(short.scores) > briefScore(long.scores) + 30, `${briefScore(short.scores)} vs ${briefScore(long.scores)}`);
});

test('the phone coach only quotes the transcript', () => {
  const transcript = 'Please make a table of our five best products for the team, like last year\'s sheet, no more than six rows.';
  const out = localCoach({ deviceId: 'd', mode: 'mission', transcript, mission: '', resultKind: 'table', extraSkills: [] });
  for (const s of out.scores) assert.ok(s.quote === '' || s.quote === NOT_SAID || transcript.includes(s.quote), s.quote);
  assert.ok(out.fixes.length <= 2);
  // It passes the same validation as a model reply.
  validateCoachResponse(JSON.parse(JSON.stringify(out)), transcript);
});

test('score maths', () => {
  const s = (skill: string, score: number): SkillScore => ({ skill, score, reason: '', quote: '' }) as SkillScore;
  assert.equal(briefScore(PART_IDS.map((p) => s(p, 3))), 100);
  assert.equal(briefScore(PART_IDS.map((p) => s(p, 0))), 0);
  assert.equal(briefScore([s('check', 2)]), 67);
  assert.deepEqual(weakest([s('goal', 2), s('reader', 0), s('output', 1), s('done', 0)], 3), ['reader', 'done', 'output']);
  assert.deepEqual(levelFor(0), { level: 1, into: 0, span: 100 });
  assert.deepEqual(levelFor(100), { level: 2, into: 0, span: 160 });
});

test('the prompt names every wanted skill and carries the transcript untouched', () => {
  const sys = buildSystemPrompt({ mode: 'mission', extraSkills: ['team'] });
  for (const id of [...PART_IDS, 'team']) assert.ok(sys.includes(`"${id}"`));
  assert.ok(!sys.includes('"answers":'));
  const user = buildUserPrompt({ deviceId: 'd', mode: 'mission', transcript: T, mission: 'M', resultKind: 'slides', extraSkills: [] });
  assert.ok(user.includes(`<<<${T}>>>`));
});
