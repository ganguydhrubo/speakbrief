// Measures a coach against the 40 test briefs.
//   node eval/run.ts                 the phone's rule-based coach (no network, no key)
//   node eval/run.ts --live          the real model, through the same code the server runs.
//                                    Needs GROQ_API_KEY or GEMINI_API_KEY in the environment.
//   --only en|hi|bn   --delay 7000   (ms between calls, to stay inside a free allowance)
//
// Two numbers decide whether the coach is good enough:
//   agreement  share of the 320 skill scores equal to the careful person's score (target 85%)
//   invented   quotes the model gave that are not an exact piece of the transcript (target 0)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localCoach } from '../shared/localCoach.ts';
import { PROMPT_VERSION, buildSystemPrompt, buildUserPrompt } from '../shared/prompt.ts';
import { isNotSaid, quoteIsVerbatim } from '../shared/text.ts';
import { PART_IDS, type CoachRequest, type CoachResponse, type ResultKind } from '../shared/types.ts';
import { extractJson, validateCoachResponse } from '../shared/validate.ts';
import { pickProvider } from '../server/src/providers.ts';

type Brief = { id: string; lang: string; level: string; kind: ResultKind; mission: string; t: string; gold: number[] };

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

const live = flag('--live');
const only = opt('--only');
const delay = Number(opt('--delay') ?? (live ? 7000 : 0));
const briefs = (JSON.parse(readFileSync(join(here, 'briefs.json'), 'utf8')).briefs as Brief[]).filter((b) => !only || b.lang === only);

const provider = live ? pickProvider(process.env) : null;
if (live && provider!.name === 'mock') {
  console.error('No key found. Set GROQ_API_KEY or GEMINI_API_KEY, then run again.');
  process.exit(2);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Row = { id: string; lang: string; level: string; got: number[] | null; gold: number[]; invented: number; retried: boolean; note: string };
const rows: Row[] = [];

for (const b of briefs) {
  const req: CoachRequest = { deviceId: 'eval-0000-0000-0000', mode: 'mission', transcript: b.t, mission: b.mission, resultKind: b.kind, extraSkills: [], localeHint: b.lang };
  let coach: CoachResponse | null = null;
  let invented = 0;
  let retried = false;
  let note = '';
  if (!provider) {
    coach = localCoach(req);
  } else {
    const system = buildSystemPrompt(req);
    const user = buildUserPrompt(req);
    for (let attempt = 0; attempt < 2 && !coach; attempt++) {
      try {
        const raw = extractJson(await provider.complete(system, user, req)) as { scores?: { quote?: string }[] };
        // Count invented quotes on the raw reply, before the checker can repair anything.
        if (attempt === 0) invented = (raw.scores ?? []).filter((s) => typeof s.quote === 'string' && !isNotSaid(s.quote) && !quoteIsVerbatim(s.quote, b.t)).length;
        coach = validateCoachResponse(raw, b.t, [...PART_IDS], attempt === 0).coach;
      } catch (e) {
        note = (e as Error).message;
        retried = true;
      }
      if (delay) await sleep(delay);
    }
  }
  const got = coach ? PART_IDS.map((p) => coach.scores.find((s) => s.skill === p)!.score) : null;
  rows.push({ id: b.id, lang: b.lang, level: b.level, got, gold: b.gold, invented, retried, note });
  process.stdout.write(got ? '.' : 'x');
}
console.log('');

function agreement(sel: Row[]) {
  let same = 0;
  let near = 0;
  let n = 0;
  for (const r of sel) {
    if (!r.got) continue;
    r.got.forEach((g, i) => {
      n++;
      if (g === r.gold[i]) same++;
      if (Math.abs(g - r.gold[i]) <= 1) near++;
    });
  }
  return { n, exact: n ? same / n : 0, withinOne: n ? near / n : 0 };
}
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

const all = agreement(rows);
const lines: string[] = [];
lines.push(`Coach: ${provider ? provider.name : 'phone rules (no AI)'}   Prompt: ${PROMPT_VERSION}   Briefs: ${rows.length}   Scored: ${rows.filter((r) => r.got).length}`);
lines.push(`Agreement with the careful person: ${pct(all.exact)} exact, ${pct(all.withinOne)} within one point (${all.n} skill scores)`);
for (const key of ['lang', 'level'] as const) {
  for (const v of [...new Set(rows.map((r) => r[key]))]) {
    const a = agreement(rows.filter((r) => r[key] === v));
    lines.push(`  ${key} ${v.padEnd(7)} ${pct(a.exact).padStart(6)} exact  ${pct(a.withinOne).padStart(6)} within one`);
  }
}
PART_IDS.forEach((p, i) => {
  const scored = rows.filter((r) => r.got);
  const same = scored.filter((r) => r.got![i] === r.gold[i]).length;
  lines.push(`  part ${p.padEnd(8)} ${pct(scored.length ? same / scored.length : 0).padStart(6)} exact`);
});
const totalGap = rows.filter((r) => r.got).map((r) => Math.abs(r.got!.reduce((a, b) => a + b, 0) - r.gold.reduce((a, b) => a + b, 0)));
lines.push(`Brief score (out of 24) is off by ${(totalGap.reduce((a, b) => a + b, 0) / Math.max(1, totalGap.length)).toFixed(2)} points on average`);
if (provider) {
  lines.push(`Invented quotes in raw replies: ${rows.reduce((n, r) => n + r.invented, 0)}   Replies that needed a retry: ${rows.filter((r) => r.retried).length}   Failed twice: ${rows.filter((r) => !r.got).length}`);
}
lines.push('', 'Misses (got / gold, parts in rubric order):');
for (const r of rows) {
  if (!r.got) lines.push(`  ${r.id}  no valid reply: ${r.note}`);
  else if (r.got.join() !== r.gold.join()) lines.push(`  ${r.id}  ${r.got.join(' ')} / ${r.gold.join(' ')}`);
}
const report = lines.join('\n');
console.log(report);
const out = join(here, provider ? 'report-live.txt' : 'report-phone-rules.txt');
writeFileSync(out, `${new Date().toISOString()}\n${report}\n`);
console.log(`\nSaved to ${out}`);
process.exit(provider && (all.exact < 0.85 || rows.some((r) => r.invented > 0)) ? 1 : 0);
