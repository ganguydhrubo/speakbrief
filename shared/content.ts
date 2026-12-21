import type { ConvId, PartId, Result, ResultKind, SkillScore } from './types.ts';

export const TRACK_IDS = ['everyday', 'student', 'office', 'data', 'building', 'agents'] as const;
export type TrackId = (typeof TRACK_IDS)[number];

export const MISSION_MODES = ['mission', 'fix', 'askback', 'spot'] as const;
export type MissionMode = (typeof MISSION_MODES)[number];

// One lesson. Everything in it ships inside the app, so the lesson works with no AI call:
// only the learner's own attempt needs the network.
export type Mission = {
  id: string; // "<track>-NN"
  level: 1 | 2 | 3;
  mode: MissionMode;
  title: string;
  // The situation card, two short lines.
  situation: string;
  resultKind: ResultKind;
  // The parts this lesson trains.
  focus: PartId[];
  // Conversation skills scored on top of the eight parts.
  extraSkills: ConvId[];
  // fix: the weak brief to improve. askback: the three questions, one per line.
  // spot: what the planted fault is (never shown before the learner answers).
  given?: string;
  // spot only: words that show the learner found the fault, for scoring with no network.
  faultKeywords?: string[];
  // What a typical first try sounds like, what it produces, and how it scores.
  weakBrief: string;
  weakResult: Result;
  weakScores: SkillScore[];
  // One strong spoken brief (20 to 40 seconds aloud), what it produces, and how it scores.
  modelBrief: string;
  strongResult: Result;
  strongScores: SkillScore[];
  takeaway: string;
};

export type TrackFile = {
  track: { id: TrackId; name: string; blurb: string };
  missions: Mission[];
};
