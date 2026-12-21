import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_PRESETS, AiError, coachWith, complete, listModels, type AiConnection } from './ai.ts';
import { composeBrief, guessResult, localCoach } from './localCoach.ts';
import { NOT_SAID, PART_IDS, type CoachRequest } from './types.ts';
import { validateCoachResponse } from './validate.ts';

const T = 'I need five slides on last month sales for my manager, who only cares about the total.';
const req: CoachRequest = { deviceId: 'd', mode: 'mission', transcript: T, mission: 'm', resultKind: 'slides', extraSkills: [] };

const good = (quote = 'for my manager') =>
  JSON.stringify({
    language: 'en',
    safe: true,
    result: { kind: 'slides', title: 'Sales', slides: [{ title: 'Sales', bullets: ['Up'] }] },
    scores: PART_IDS.map((skill) => (skill === 'reader' ? { skill, score: 2, reason: 'Named.', quote } : { skill, score: 0, reason: 'Not said.', quote: NOT_SAID })),
    missing: ['context'],
    didWell: 'You named the reader.',
    fixes: [],
    betterBrief: 'Better.',
    takeaway: 'Name the reader.',
  });

function fake(replies: (Response | (() => Response))[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = replies.shift();
    if (!next) throw new Error('no more replies');
    return typeof next === 'function' ? next() : next;
  }) as unknown as typeof fetch;
  return { f, calls };
}
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

test('each kind of provider is called in its own shape', async () => {
  const openai: AiConnection = { kind: 'openai', baseUrl: 'https://api.groq.com/openai/v1/', model: 'm1', key: 'k1' };
  let x = fake([ok({ choices: [{ message: { content: 'hello' } }] })]);
  assert.equal(await complete(openai, 'S', 'U', x.f), 'hello');
  assert.equal(x.calls[0].url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal((x.calls[0].init.headers as Record<string, string>).authorization, 'Bearer k1');
  assert.deepEqual(JSON.parse(x.calls[0].init.body as string).messages, [{ role: 'system', content: 'S' }, { role: 'user', content: 'U' }]);

  x = fake([ok({ content: [{ type: 'text', text: 'hi' }] })]);
  assert.equal(await complete({ kind: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', model: 'c', key: 'k2' }, 'S', 'U', x.f), 'hi');
  assert.equal(x.calls[0].url, 'https://api.anthropic.com/v1/messages');
  assert.equal((x.calls[0].init.headers as Record<string, string>)['x-api-key'], 'k2');
  assert.equal(JSON.parse(x.calls[0].init.body as string).system, 'S');

  x = fake([ok({ candidates: [{ content: { parts: [{ text: 'a' }, { text: 'b' }] } }] })]);
  assert.equal(await complete({ kind: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'g', key: 'k3' }, 'S', 'U', x.f), 'ab');
  assert.equal(x.calls[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/g:generateContent');
  assert.equal((x.calls[0].init.headers as Record<string, string>)['x-goog-api-key'], 'k3');
});

test('a round with the learner own AI is checked like the server checks it', async () => {
  const c: AiConnection = { kind: 'openai', baseUrl: 'https://x/v1', model: 'm', key: 'k' };
  const wrap = (text: string) => ok({ choices: [{ message: { content: text } }] });
  // A good reply first time.
  let x = fake([wrap(good())]);
  assert.equal((await coachWith(c, req, x.f)).coach.scores.find((s) => s.skill === 'reader')!.quote, 'for my manager');
  // An invented quote is asked about once, then removed.
  x = fake([wrap(good('for the sales director')), wrap(good('for the sales director'))]);
  const out = await coachWith(c, req, x.f);
  assert.equal(x.calls.length, 2);
  assert.equal(out.droppedQuotes, 1);
  assert.equal(out.coach.scores.find((s) => s.skill === 'reader')!.quote, '');
  // A refused key is not retried.
  x = fake([new Response('no', { status: 401 })]);
  await assert.rejects(coachWith(c, req, x.f), (e) => e instanceof AiError && e.status === 401);
  assert.equal(x.calls.length, 1);
  // Two bad replies fail, so the app falls back to the engine.
  x = fake([wrap('nope'), wrap('still nope')]);
  await assert.rejects(coachWith(c, req, x.f));
});

test('model lists are read from both list shapes', async () => {
  let x = fake([ok({ data: [{ id: 'b' }, { id: 'a' }, { id: 'a' }] })]);
  assert.deepEqual(await listModels({ kind: 'openai', baseUrl: 'https://x/v1', key: 'k' }, x.f), ['a', 'b']);
  x = fake([ok({ models: [{ name: 'models/gemini-x' }] })]);
  assert.deepEqual(await listModels({ kind: 'gemini', baseUrl: 'https://g/v1beta', key: 'k' }, x.f), ['gemini-x']);
  x = fake([new Response('no', { status: 403 })]);
  await assert.rejects(listModels({ kind: 'openai', baseUrl: 'https://x/v1', key: 'bad' }, x.f), (e) => e instanceof AiError && e.status === 403);
});

test('every preset is complete and uses a secure address', () => {
  for (const p of AI_PRESETS) {
    assert.ok(p.baseUrl.startsWith('https://') && p.keyPage.startsWith('https://') && p.name && p.id, p.id);
  }
  assert.equal(new Set(AI_PRESETS.map((p) => p.id)).size, AI_PRESETS.length);
});

test('the engine builds a clean brief from the learner own sentences and invents nothing', () => {
  const t = 'It is for my manager. I need five slides on October sales. We sold 420 units.';
  const brief = composeBrief(t);
  // The ask comes first, every sentence said is kept, and missing parts are blanks to fill.
  assert.ok(brief.startsWith('I need five slides on October sales.'), brief);
  for (const s of ['It is for my manager.', 'We sold 420 units.']) assert.ok(brief.includes(s), brief);
  assert.match(brief, /\[add: /);
  const words = brief.replace(/\[add:[^\]]*\]/g, '').split(/\s+/).filter(Boolean);
  for (const w of words) assert.ok(t.includes(w), `"${w}" is not the learner's word`);
});

test('with no lesson samples the engine shows what an AI would have to guess', () => {
  const out = localCoach({ ...req, mode: 'free', transcript: 'Make a report.', mission: '' });
  assert.equal(out.result.kind, 'doc');
  assert.equal(out.result.kind === 'doc' && out.result.title, 'What an AI would have to guess');
  validateCoachResponse(JSON.parse(JSON.stringify(out)), 'Make a report.');
  const none = guessResult(PART_IDS.map((skill) => ({ skill, score: 3, reason: '', quote: '' })));
  assert.equal(none.kind === 'doc' && none.title, 'Nothing left to guess');
});

test('the trained engine scores a full brief far above an empty one and quotes only real words', () => {
  const strong = 'I need a five slide update on last month sales for my manager, so she can set next month targets. We sold 420 units, up 12 percent. She only cares about the total and the trend. Keep it plain, no jargon. It is right if she can read it in two minutes.';
  const a = localCoach({ ...req, transcript: strong });
  const b = localCoach({ ...req, transcript: 'Make a presentation.' });
  const total = (r: typeof a) => r.scores.reduce((n, s) => n + s.score, 0);
  assert.ok(total(a) >= total(b) + 8, `${total(a)} vs ${total(b)}`);
  for (const s of a.scores) assert.ok(s.quote === '' || s.quote === NOT_SAID || strong.includes(s.quote), s.quote);
  assert.deepEqual(localCoach({ ...req, transcript: ' ' }).scores.map((s) => s.score), [0, 0, 0, 0, 0, 0, 0, 0]);
});
