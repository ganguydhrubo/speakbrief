import { PART_IDS, type PartId } from './types.ts';

// How a brief is turned into numbers for the trained engine. Training (eval/train.ts) and the
// app use this same file, so what the model learned is exactly what it sees on the phone.

export const MODEL_PARTS = PART_IDS.filter((p) => p !== 'order') as Exclude<PartId, 'order'>[];

export const HASH_SIZE = 4096;

export function tokens(text: string): string[] {
  return (text.toLowerCase().normalize('NFC').match(/[\p{L}\p{M}]+|[\p{N}]+/gu) ?? []).map((t) => (/^\p{N}+$/u.test(t) ? '<n>' : t));
}

// FNV-1a, 32 bit.
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % HASH_SIZE;
}

// The hashed word and word-pair features that are present in a piece of text.
export function textFeatures(text: string): number[] {
  const t = tokens(text);
  const on = new Set<number>();
  for (let i = 0; i < t.length; i++) {
    on.add(hash(`1:${t[i]}`));
    if (i + 1 < t.length) on.add(hash(`2:${t[i]} ${t[i + 1]}`));
    if (i + 2 < t.length) on.add(hash(`3:${t[i]} ${t[i + 1]} ${t[i + 2]}`));
  }
  return [...on];
}

export type RuleRead = { score: number; groups: string[] };

// Dense features placed after the hashed ones: what the hand-written rules saw, and the
// size of the brief. The rules stay useful as strong hints; the model learns when to trust them.
export const GROUP_NAMES = [
  'goal:ask', 'goal:why',
  'context:who', 'context:situation', 'context:material',
  'reader:named', 'reader:about', 'reader:loose',
  'output:form', 'output:length', 'output:shape',
  'limits:must', 'limits:not', 'limits:time', 'limits:tone', 'limits:means', 'limits:loose',
  'example:sample', 'example:avoid', 'example:loose',
  'done:check', 'done:loose',
];

const SIZE_BUCKETS = [8, 15, 25, 40, 60, 90];

export const DENSE_SIZE = GROUP_NAMES.length + MODEL_PARTS.length * 4 + SIZE_BUCKETS.length + 1 + 3 + 3 + 1;
export const FEATURE_SIZE = HASH_SIZE + DENSE_SIZE;

export function features(text: string, rules: Record<string, RuleRead>): number[] {
  const on = textFeatures(text);
  let at = HASH_SIZE;
  for (const name of GROUP_NAMES) {
    const [part, group] = name.split(':');
    if (rules[part]?.groups.includes(group)) on.push(at);
    at++;
  }
  for (const part of MODEL_PARTS) {
    on.push(at + Math.min(3, Math.max(0, rules[part]?.score ?? 0)));
    at += 4;
  }
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  let bucket = SIZE_BUCKETS.findIndex((b) => words < b);
  if (bucket < 0) bucket = SIZE_BUCKETS.length;
  on.push(at + bucket);
  at += SIZE_BUCKETS.length + 1;
  const numbers = (text.match(/\p{N}+/gu) ?? []).length;
  on.push(at + Math.min(2, numbers));
  at += 3;
  const sentences = text.split(/[.!?।]+/).filter((s) => s.trim()).length;
  on.push(at + Math.min(2, Math.max(0, sentences - 1)));
  at += 3;
  on.push(at); // bias
  return on;
}

// The model: for each part, four rows of weights (one per score 0 to 3), stored as whole
// numbers in a small range and multiplied by `scale` when used.
export type Model = {
  version: string;
  hashSize: number;
  featureSize: number;
  scale: number;
  // base64 of Int8Array, length parts * 4 * featureSize, in MODEL_PARTS order.
  weights: string;
  trainedOn: number;
  heldOut: { briefs: number; exact: number; withinOne: number };
};

export function decodeWeights(model: Model): Int8Array {
  const bin = atob(model.weights);
  const out = new Int8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = (bin.charCodeAt(i) << 24) >> 24;
  return out;
}

// Scores for one part: the four class totals, before picking the largest.
export function classTotals(w: Int8Array, partIndex: number, featureSize: number, on: number[]): number[] {
  const out = [0, 0, 0, 0];
  const base = partIndex * 4 * featureSize;
  for (let k = 0; k < 4; k++) {
    let sum = 0;
    const row = base + k * featureSize;
    for (const f of on) sum += w[row + f];
    out[k] = sum;
  }
  return out;
}

export function argmax(v: number[]): number {
  let best = 0;
  for (let i = 1; i < v.length; i++) if (v[i] > v[best]) best = i;
  return best;
}
