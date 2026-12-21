import { PART_IDS, type SkillId, type SkillScore } from './types.ts';

// The brief score the learner sees: the eight parts, out of 100.
// Length earns nothing; only the parts count.
export function briefScore(scores: SkillScore[]): number {
  const parts = scores.filter((s) => (PART_IDS as readonly string[]).includes(s.skill));
  if (parts.length === 0) {
    // Ask-back and Spot rounds have no parts; score the skills that were judged.
    if (scores.length === 0) return 0;
    return Math.round((scores.reduce((n, s) => n + s.score, 0) / (scores.length * 3)) * 100);
  }
  return Math.round((parts.reduce((n, s) => n + s.score, 0) / (PART_IDS.length * 3)) * 100);
}

// The weakest skills first; ties keep the order of the skill model.
export function weakest(scores: SkillScore[], n = 3): SkillId[] {
  return scores
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.score < 2)
    .sort((a, b) => a.s.score - b.s.score || a.i - b.i)
    .slice(0, n)
    .map(({ s }) => s.skill);
}

export function levelFor(xp: number): { level: number; into: number; span: number } {
  // Each level needs 60 more points than the one before: 100, 160, 220, ...
  let level = 1;
  let span = 100;
  let left = xp;
  while (left >= span) {
    left -= span;
    level++;
    span += 60;
  }
  return { level, into: left, span };
}
