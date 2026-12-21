// The skill model. Every lesson, score and tip comes from these fourteen skills.

export const PART_IDS = ['goal', 'context', 'reader', 'output', 'limits', 'example', 'done', 'order'] as const;
export const CONV_IDS = ['answers', 'correct', 'breakdown', 'steer', 'check', 'team'] as const;
export const SKILL_IDS = [...PART_IDS, ...CONV_IDS] as const;

export type PartId = (typeof PART_IDS)[number];
export type ConvId = (typeof CONV_IDS)[number];
export type SkillId = (typeof SKILL_IDS)[number];
export type Score = 0 | 1 | 2 | 3;

// Shown instead of a quote when the learner did not say the part at all.
export const NOT_SAID = 'not said';

export type SkillScore = {
  skill: SkillId;
  score: Score;
  reason: string;
  // An exact piece of the learner's transcript, or NOT_SAID when the score is 0,
  // or empty when there is a score but no single piece to point at.
  quote: string;
};

export const RESULT_KINDS = ['slides', 'table', 'email', 'screen', 'agents', 'doc', 'plan'] as const;
export type ResultKind = (typeof RESULT_KINDS)[number];

export const SCREEN_ELEMENT_TYPES = ['header', 'text', 'input', 'button', 'list', 'image', 'card'] as const;
export type ScreenElementType = (typeof SCREEN_ELEMENT_TYPES)[number];

export type Result =
  | { kind: 'slides'; title: string; slides: { title: string; bullets: string[] }[] }
  | { kind: 'table'; title: string; columns: string[]; rows: string[][] }
  | { kind: 'email'; subject: string; body: string }
  | { kind: 'screen'; title: string; elements: { type: ScreenElementType; label: string }[] }
  | {
      kind: 'agents';
      title: string;
      agents: { role: string; does: string; handsTo: string }[];
      approvals: string[];
      stopWhen: string;
    }
  | { kind: 'doc'; title: string; sections: { heading: string; body: string }[] }
  | { kind: 'plan'; title: string; steps: { when: string; what: string }[] };

export type Fix = { skill: SkillId; tip: string };

export type CoachResponse = {
  // BCP 47 tag of the language the learner spoke, e.g. "en", "hi", "bn".
  language: string;
  // False when the coach politely declined a harmful job. Then result is a short doc saying so.
  safe: boolean;
  result: Result;
  scores: SkillScore[];
  // The two or three weakest parts, weakest first.
  missing: SkillId[];
  didWell: string;
  // At most two.
  fixes: Fix[];
  betterBrief: string;
  takeaway: string;
};

export const MODES = ['mission', 'fix', 'askback', 'spot', 'free'] as const;
export type Mode = (typeof MODES)[number];

export type CoachRequest = {
  deviceId: string;
  mode: Mode;
  // What the learner really said (not the cleaned text). On a second try where the learner
  // only added the missing parts, the app sends the first try and the addition joined together.
  transcript: string;
  // The situation the learner was given. Empty for free practice.
  mission: string;
  resultKind: ResultKind;
  // Conversation skills to score on top of the eight parts.
  extraSkills: ConvId[];
  // Fix mode: the weak brief. Ask-back mode: the three questions. Spot mode: the planted fault.
  given?: string;
  // The language the phone was listening in, as a hint only.
  localeHint?: string;
};

export type Quota = { used: number; limit: number };

export type CoachReply =
  | { ok: true; coach: CoachResponse; quota: Quota; droppedQuotes: number }
  | { ok: false; error: 'limit' | 'bad_request' | 'coach_unavailable'; message: string; quota?: Quota };

export const MAX_TRANSCRIPT_CHARS = 2400; // about 90 seconds of fast speech, with room to spare
export const DAILY_LIMIT = 15;
