import { FEATURE_SIZE, HASH_SIZE, MODEL_PARTS, argmax, classTotals, decodeWeights, features, textFeatures, type RuleRead } from './features.ts';
import { MODEL } from './model.ts';
import type { PartId, Score } from './types.ts';

// The trained engine: scores the seven spoken parts of a brief on the phone, with no network.
// It was trained by eval/train.ts; its measured agreement is in eval/report-engine.txt.

let weights: Int8Array | null = null;
function w(): Int8Array {
  if (!weights) {
    if (MODEL.featureSize !== FEATURE_SIZE || MODEL.hashSize !== HASH_SIZE) throw new Error('The engine model does not match this version of the features. Run: node eval/train.ts');
    weights = decodeWeights(MODEL);
  }
  return weights;
}

export const ENGINE_VERSION = MODEL.version;

export function predictParts(transcript: string, rules: Record<string, RuleRead>): Record<Exclude<PartId, 'order'>, Score> {
  const out = {} as Record<Exclude<PartId, 'order'>, Score>;
  const said = transcript.trim().split(/\s+/).filter(Boolean).length >= 2;
  const on = said ? features(transcript, rules) : [];
  MODEL_PARTS.forEach((part, p) => {
    out[part] = said ? (argmax(classTotals(w(), p, FEATURE_SIZE, on)) as Score) : 0;
  });
  return out;
}

// The piece of the learner's own words that most supports a part's score: the clause whose
// words pull hardest away from "not said". It is cut straight from the transcript.
export function evidence(transcript: string, part: Exclude<PartId, 'order'>, score: Score): string | null {
  if (score === 0) return null;
  const p = MODEL_PARTS.indexOf(part);
  const model = w();
  const base = p * 4 * FEATURE_SIZE;
  const clauses: { start: number; end: number }[] = [];
  const re = /[^.!?।,;]+/gu;
  for (let m = re.exec(transcript); m; m = re.exec(transcript)) {
    const lead = m[0].length - m[0].trimStart().length;
    const text = m[0].trim();
    if (text.split(/\s+/).length >= 2) clauses.push({ start: m.index + lead, end: m.index + lead + text.length });
  }
  let best: { text: string; pull: number } | null = null;
  for (const c of clauses) {
    let text = transcript.slice(c.start, c.end);
    const words = text.split(/\s+/);
    if (words.length > 20) text = words.slice(0, 20).join(' ');
    let pull = 0;
    for (const f of textFeatures(text)) pull += model[base + score * FEATURE_SIZE + f] - model[base + f];
    if (!best || pull > best.pull) best = { text, pull };
  }
  return best && transcript.includes(best.text) ? best.text : null;
}
