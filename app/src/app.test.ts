// Run from the project root: node --test "app/src/*.test.ts"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { palettes } from './palette.ts';
import { addScores, bestFor, bumpStreak, dayOf, finishRound, freshState, liveStreak, pickDrill, skillLevels, weekScore, xpFor, type Streak } from './progress.ts';
import { clock, shift } from './reminderTime.ts';

const none: Streak = { count: 0, lastDay: null, rests: 0, usedRest: false };

test('one round a day builds the streak; a second round the same day changes nothing', () => {
  let s = bumpStreak(none, '2026-12-01');
  assert.equal(s.count, 1);
  s = bumpStreak(s, '2026-12-01');
  assert.equal(s.count, 1);
  s = bumpStreak(s, '2026-12-02');
  assert.equal(s.count, 2);
});

test('five days in a row earn a rest day, and it covers one missed day', () => {
  let s = none;
  for (const d of ['01', '02', '03', '04', '05']) s = bumpStreak(s, `2026-12-${d}`);
  assert.deepEqual({ count: s.count, rests: s.rests }, { count: 5, rests: 1 });
  s = bumpStreak(s, '2026-12-07'); // the 6th was missed
  assert.deepEqual({ count: s.count, rests: s.rests, usedRest: s.usedRest }, { count: 6, rests: 0, usedRest: true });
});

test('a missed day with no rest day starts again at 1, and two missed days always do', () => {
  let s = bumpStreak(bumpStreak(none, '2026-12-01'), '2026-12-02');
  assert.equal(bumpStreak(s, '2026-12-04').count, 1);
  s = { count: 9, lastDay: '2026-12-01', rests: 2, usedRest: false };
  assert.equal(bumpStreak(s, '2026-12-04').count, 1);
});

test('rest days never go above two', () => {
  let s = none;
  for (let i = 1; i <= 28; i++) s = bumpStreak(s, `2026-11-${String(i).padStart(2, '0')}`);
  assert.equal(s.count, 28);
  assert.equal(s.rests, 2);
});

test('the streak shown today is honest about a lapse', () => {
  const s: Streak = { count: 4, lastDay: '2026-12-10', rests: 0, usedRest: false };
  assert.deepEqual(liveStreak(s, '2026-12-10'), { count: 4, safe: true, atRisk: false });
  assert.deepEqual(liveStreak(s, '2026-12-11'), { count: 4, safe: false, atRisk: false });
  assert.deepEqual(liveStreak(s, '2026-12-12'), { count: 0, safe: false, atRisk: false });
  assert.deepEqual(liveStreak({ ...s, rests: 1 }, '2026-12-12'), { count: 4, safe: false, atRisk: true });
  assert.deepEqual(liveStreak(none, '2026-12-12'), { count: 0, safe: false, atRisk: false });
});

test('streaks cross a month and a year end', () => {
  assert.equal(bumpStreak({ count: 3, lastDay: '2026-12-31', rests: 0, usedRest: false }, '2027-01-01').count, 4);
  assert.equal(bumpStreak({ count: 3, lastDay: '2027-02-28', rests: 0, usedRest: false }, '2027-03-01').count, 4);
  assert.equal(dayOf(new Date(2026, 0, 5)), '2026-01-05');
});

test('skill levels keep the last ten scores', () => {
  let skills = {};
  for (let i = 0; i < 12; i++) skills = addScores(skills, [{ skill: 'goal', score: i < 2 ? 0 : 3, reason: '', quote: '' }]);
  const goal = skillLevels(skills).find((l) => l.skill === 'goal')!;
  assert.equal(goal.tries, 10);
  assert.equal(goal.level, 1);
  assert.equal(skillLevels(skills).find((l) => l.skill === 'team')!.level, null);
  assert.equal(skillLevels(skills).length, 14);
});

test('this week is the last seven days, by best score', () => {
  const attempts = [
    { missionId: 'a', day: '2026-12-20', first: 20, best: 80 },
    { missionId: 'b', day: '2026-12-15', first: 30, best: 60 },
    { missionId: 'c', day: '2026-12-10', first: 30, best: 40 },
  ];
  assert.deepEqual(weekScore(attempts, '2026-12-21'), { score: 70, rounds: 2, lastWeek: 40 });
  assert.deepEqual(weekScore([], '2026-12-21'), { score: null, rounds: 0, lastWeek: null });
  assert.equal(bestFor([...attempts, { missionId: 'a', day: '2026-12-21', first: 10, best: 50 }], 'a'), 80);
  assert.equal(bestFor(attempts, 'zzz'), null);
});

test('points reward showing up, the score and the improvement', () => {
  assert.equal(xpFor(0, 0), 10);
  assert.equal(xpFor(25, 100), 40);
  assert.equal(xpFor(90, 50), 20);
});

test('finishing a round saves the attempt, the skills, the streak and the points', () => {
  const s = finishRound(freshState('device-1', 'en-US'), { missionId: 'office-01', day: '2026-12-21', first: 17, best: 96 }, [{ skill: 'reader', score: 3, reason: '', quote: '' }]);
  assert.equal(s.attempts.length, 1);
  assert.equal(s.streak.count, 1);
  assert.deepEqual(s.skills.reader, [3]);
  assert.equal(s.xp, 39);
});

test("today's drill is a lesson not yet done, and the tracks take turns by date", () => {
  const missions = [
    { id: 'a-01', track: 'a', level: 1 },
    { id: 'a-02', track: 'a', level: 1 },
    { id: 'b-01', track: 'b', level: 1 },
  ];
  const d1 = pickDrill(missions, [], '2026-01-01');
  const d2 = pickDrill(missions, [], '2026-01-02');
  assert.notEqual(d1.slice(0, 1), d2.slice(0, 1));
  const done = (id: string) => ({ missionId: id, day: '2026-01-01', first: 10, best: 50 });
  assert.equal(pickDrill(missions, [done('a-01'), done('b-01')], '2026-01-01'), 'a-02');
  // Everything done: the weakest lesson comes back.
  assert.equal(pickDrill(missions, [done('a-01'), done('b-01'), { ...done('a-02'), best: 20 }], '2026-01-03'), 'a-02');
});

test('reminder time moves in half hours and wraps at midnight', () => {
  assert.deepEqual(shift(19, 0, 30), { hour: 19, minute: 30 });
  assert.deepEqual(shift(0, 0, -30), { hour: 23, minute: 30 });
  assert.equal(clock(19, 0), '7:00 pm');
  assert.equal(clock(0, 30), '12:30 am');
  assert.equal(clock(12, 0), '12:00 pm');
});

// WCAG 2 contrast.
function lum(hex: string): number {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('every text and ground pair the app uses meets AA (4.5:1) in light and dark', () => {
  const bad: string[] = [];
  for (const [name, p] of Object.entries(palettes)) {
    const pairs: [string, string, string][] = [
      ['ink on ground', p.ink, p.ground],
      ['ink on swash', p.ink, p.swash],
      ['saffron on ink', p.cta, p.hero],
      ['accent on sunk', p.accent, p.sunk],
      ['ink on card', p.ink, p.card],
      ['ink on sunk', p.ink, p.sunk],
      ['soft on ground', p.soft, p.ground],
      ['soft on card', p.soft, p.card],
      ['soft on sunk', p.soft, p.sunk],
      ['accent on ground', p.accent, p.ground],
      ['accent on card', p.accent, p.card],
      ['accent on accentSoft', p.accent, p.accentSoft],
      ['ink on accentSoft', p.ink, p.accentSoft],
      ['soft on accentSoft', p.soft, p.accentSoft],
      ['onAccent on accent', p.onAccent, p.accent],
      ['onCta on cta', p.onCta, p.cta],
      ['good on goodSoft', p.good, p.goodSoft],
      ['mid on midSoft', p.mid, p.midSoft],
      ['ink on midSoft', p.ink, p.midSoft],
      ['mid on ground', p.mid, p.ground],
      ['soft on lowSoft', p.soft, p.lowSoft],
      ['low on lowSoft', p.low, p.lowSoft],
      ['onHero on hero', p.onHero, p.hero],
      ['onHeroSoft on hero', p.onHeroSoft, p.hero],
      ['ground on ink (mock button)', p.ground, p.ink],
    ];
    for (const [what, fg, bg] of pairs) if (ratio(fg, bg) < 4.5) bad.push(`${name}: ${what} is ${ratio(fg, bg).toFixed(2)}`);
  }
  assert.deepEqual(bad, []);
});

test('every word on screen comes from the strings file', () => {
  // A JSX text node with letters in it, outside the strings file, is a hard-coded word.
  const files = ['app/index.tsx', 'app/practice.tsx', 'app/progress.tsx', 'app/settings.tsx', 'app/setup.tsx', 'app/welcome.tsx', 'app/privacy.tsx', 'round/Round.tsx', 'components/SpeakPanel.tsx', 'components/Meter.tsx', 'components/BottomNav.tsx'];
  for (const f of files) {
    const src = readFileSync(new URL(`./${f}`, import.meta.url), 'utf8');
    const hits = [...src.matchAll(/>\s*([A-Z][a-z]+(?: [a-z]+)+[.!?]?)\s*</g)].map((m) => m[1]);
    assert.deepEqual(hits, [], `${f} has words outside strings.ts`);
  }
});
