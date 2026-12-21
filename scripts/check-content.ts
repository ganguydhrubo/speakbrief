// Checks every content file. Run: node scripts/check-content.ts [file ...]
// With no arguments it checks all six tracks and the totals the app promises.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MISSION_MODES, TRACK_IDS, type Mission, type TrackFile } from '../shared/content.ts';
import { CONV_IDS, NOT_SAID, PART_IDS, RESULT_KINDS, type SkillScore } from '../shared/types.ts';
import { parseResult, wantedSkills } from '../shared/validate.ts';
import { quoteIsVerbatim, wordCount } from '../shared/text.ts';
import { briefScore } from '../shared/score.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors: string[] = [];
const err = (where: string, msg: string) => errors.push(`${where}: ${msg}`);

function checkScores(where: string, scores: unknown, m: Mission, source: string): SkillScore[] {
  const wanted = wantedSkills(m.mode, m.extraSkills ?? []);
  if (!Array.isArray(scores)) {
    err(where, 'scores must be a list');
    return [];
  }
  const ids = scores.map((s) => s?.skill);
  if (ids.join(',') !== wanted.join(',')) err(where, `skills must be exactly [${wanted.join(', ')}] in that order, got [${ids.join(', ')}]`);
  for (const s of scores as SkillScore[]) {
    const w = `${where}.${s.skill}`;
    if (![0, 1, 2, 3].includes(s.score)) err(w, 'score must be 0 to 3');
    if (typeof s.reason !== 'string' || s.reason.trim() === '') err(w, 'reason is empty');
    else if (wordCount(s.reason) > 18) err(w, `reason is ${wordCount(s.reason)} words; at most 18`);
    if (/\bwrong\b/i.test(s.reason ?? '')) err(w, 'the coach never says "wrong"');
    if (s.score === 0) {
      if (s.quote !== NOT_SAID) err(w, `score 0 needs quote "${NOT_SAID}"`);
    } else if (s.skill === 'order' && s.quote === '') {
      // Order may have no single quote.
    } else if (typeof s.quote !== 'string' || !quoteIsVerbatim(s.quote, source)) {
      err(w, `quote is not an exact piece of the brief: "${s.quote}"`);
    } else if (wordCount(s.quote) > 22) {
      err(w, `quote is ${wordCount(s.quote)} words; at most 22`);
    }
  }
  return scores as SkillScore[];
}

function checkMission(file: string, trackId: string, m: Mission, seen: Set<string>) {
  const where = `${file} ${m.id ?? '(no id)'}`;
  if (!new RegExp(`^${trackId}-\\d\\d$`).test(m.id ?? '')) err(where, `id must look like ${trackId}-01`);
  if (seen.has(m.id)) err(where, 'id is used twice');
  seen.add(m.id);
  if (![1, 2, 3].includes(m.level)) err(where, 'level must be 1, 2 or 3');
  if (!MISSION_MODES.includes(m.mode)) err(where, `mode must be one of ${MISSION_MODES.join(', ')}`);
  if (!RESULT_KINDS.includes(m.resultKind)) err(where, 'unknown resultKind');
  if (typeof m.title !== 'string' || m.title.length < 3 || m.title.length > 40) err(where, 'title must be 3 to 40 characters');
  if (typeof m.situation !== 'string' || m.situation.length < 30 || m.situation.length > 230) err(where, 'situation must be 30 to 230 characters (two short lines)');
  if (!Array.isArray(m.focus) || m.focus.length < 1 || m.focus.length > 3 || m.focus.some((f) => !PART_IDS.includes(f))) err(where, 'focus must name 1 to 3 of the eight parts');
  if (!Array.isArray(m.extraSkills) || m.extraSkills.some((f) => !CONV_IDS.includes(f))) err(where, 'extraSkills must be a list of conversation skills');
  if (m.mode !== 'mission' && (typeof m.given !== 'string' || m.given.trim() === '')) err(where, `${m.mode} needs "given"`);
  if (m.mode === 'mission' && m.given !== undefined) err(where, 'a plain mission has no "given"');
  if (m.mode === 'askback' && (m.given ?? '').split('\n').filter((l) => l.trim()).length !== 3) err(where, 'askback "given" must be three questions, one per line');
  if (m.mode === 'fix' && m.given !== m.weakBrief) err(where, 'fix: "given" must equal weakBrief');
  if (m.mode === 'spot') {
    if (!Array.isArray(m.faultKeywords) || m.faultKeywords.length < 2) err(where, 'spot needs at least two faultKeywords');
    else if (!m.faultKeywords.some((k) => (m.modelBrief ?? '').toLowerCase().includes(k.toLowerCase()))) err(where, 'spot: modelBrief must use at least one faultKeyword');
  }

  for (const key of ['weakBrief', 'modelBrief', 'takeaway'] as const) {
    if (typeof m[key] !== 'string' || m[key].trim() === '') err(where, `${key} is empty`);
  }
  const modelWords = wordCount(m.modelBrief ?? '');
  // 20 to 40 seconds aloud at an easy pace is about 50 to 110 words.
  if (m.mode === 'mission' || m.mode === 'fix') {
    if (modelWords < 45 || modelWords > 115) err(where, `modelBrief is ${modelWords} words; 45 to 115 (20 to 40 seconds aloud)`);
  } else if (modelWords < 15 || modelWords > 115) err(where, `modelBrief is ${modelWords} words; 15 to 115`);
  if (wordCount(m.weakBrief ?? '') > 60) err(where, 'weakBrief is over 60 words');
  if (wordCount(m.takeaway ?? '') > 14) err(where, 'takeaway is over 14 words');
  if (/[—]/.test(JSON.stringify(m))) err(where, 'no long dashes; use a comma or a full stop');

  for (const key of ['weakResult', 'strongResult'] as const) {
    try {
      const r = parseResult(m[key], key);
      if (r.kind !== m.resultKind) err(where, `${key}.kind is ${r.kind}, mission says ${m.resultKind}`);
    } catch (e) {
      err(where, (e as Error).message);
    }
  }

  const weak = checkScores(`${where} weakScores`, m.weakScores, m, m.weakBrief ?? '');
  const strong = checkScores(`${where} strongScores`, m.strongScores, m, m.modelBrief ?? '');
  if (weak.length && strong.length) {
    const w = briefScore(weak);
    const s = briefScore(strong);
    if (s < 75) err(where, `the model brief scores ${s}; it must reach 75`);
    if (w > 45) err(where, `the weak brief scores ${w}; it must stay at 45 or under`);
    if (s - w < 35) err(where, `the gap between weak (${w}) and strong (${s}) must be at least 35`);
  }
}

const args = process.argv.slice(2);
const files = args.length > 0 ? args : TRACK_IDS.map((t) => join(root, 'content', 'missions', `${t}.json`));
const seen = new Set<string>();
let total = 0;
const modes: Record<string, number> = {};

for (const file of files) {
  const name = file.replace(/\\/g, '/').split('/').pop()!;
  if (!existsSync(file)) {
    err(name, 'file is missing');
    continue;
  }
  let data: TrackFile;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    err(name, `not valid JSON: ${(e as Error).message}`);
    continue;
  }
  const id = data.track?.id;
  if (!TRACK_IDS.includes(id)) err(name, 'track.id is not one of the six tracks');
  if (name !== `${id}.json` && name !== 'EXAMPLE.json') err(name, `file name must be ${id}.json`);
  if (!data.track?.name || !data.track?.blurb) err(name, 'track needs a name and a blurb');
  if (!Array.isArray(data.missions)) {
    err(name, 'missions must be a list');
    continue;
  }
  if (name !== 'EXAMPLE.json') {
    if (data.missions.length < 10) err(name, `has ${data.missions.length} missions; at least 10`);
    for (const mode of ['fix', 'askback', 'spot']) {
      if (!data.missions.some((m) => m.mode === mode)) err(name, `needs at least one "${mode}" mission`);
    }
    const levels = data.missions.map((m) => m.level);
    for (let i = 1; i < levels.length; i++) if (levels[i] < levels[i - 1]) err(name, 'missions must go from easy to hard (levels never go down)');
    for (const l of [1, 2, 3]) if (!levels.includes(l as 1)) err(name, `no level ${l} mission`);
  }
  for (const m of data.missions) {
    checkMission(name, id, m, seen);
    modes[m.mode] = (modes[m.mode] ?? 0) + 1;
    total++;
  }
}

if (args.length === 0 && total < 60) err('content', `${total} missions in all; at least 60`);

if (errors.length > 0) {
  console.error(errors.join('\n'));
  console.error(`\n${errors.length} problem(s) in ${total} missions.`);
  process.exit(1);
}
console.log(`OK: ${total} missions in ${files.length} file(s). Modes: ${JSON.stringify(modes)}`);
