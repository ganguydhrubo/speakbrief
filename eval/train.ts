// Trains the engine that scores briefs on the phone.
//   node eval/train.ts            train, measure on briefs never seen in training, write shared/model.ts
//   node eval/train.ts --dry      the same, without writing the model
//
// Data: eval/train/set-*.jsonl, 450 briefs labelled by the rubric in shared/prompt.ts (labels were
// written by an AI following the rubric, not by a human panel). One brief in five is held out
// and never trained on. The 40 briefs in eval/briefs.json are a second, separate check.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FEATURE_SIZE, HASH_SIZE, MODEL_PARTS, argmax, features, type Model } from '../shared/features.ts';
import { ruleReads } from '../shared/rules.ts';

type Row = { id: string; lang: string; t: string; gold: number[] };

const here = dirname(fileURLToPath(import.meta.url));
const dry = process.argv.includes('--dry');

const rows: Row[] = readdirSync(join(here, 'train'))
  .filter((f) => f.endsWith('.jsonl'))
  .sort()
  .flatMap((f) => readFileSync(join(here, 'train', f), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Row));
const check: Row[] = (JSON.parse(readFileSync(join(here, 'briefs.json'), 'utf8')).briefs as (Row & { level: string })[]).map((b) => ({ id: b.id, lang: b.lang, t: b.t, gold: b.gold }));

// A fixed split, so the held-out briefs are the same on every run: every fifth brief of each set.
const heldOut = rows.filter((_, i) => i % 5 === 4);
const train = rows.filter((_, i) => i % 5 !== 4);

const feat = (r: Row) => features(r.t, ruleReads(r.t));

// Softmax regression with L2, one model per part, plain gradient descent with a decaying step.
function fit(data: { on: number[]; y: number }[], l2: number, epochs: number): Float64Array {
  const w = new Float64Array(4 * FEATURE_SIZE);
  // A fixed shuffle order from a small generator, so training gives the same model every time.
  let seed = 12345;
  const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  const order = data.map((_, i) => i);
  for (let e = 0; e < epochs; e++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const step = 0.25 / (1 + e * 0.05);
    for (const i of order) {
      const { on, y } = data[i];
      const z = [0, 0, 0, 0];
      for (let k = 0; k < 4; k++) for (const f of on) z[k] += w[k * FEATURE_SIZE + f];
      const m = Math.max(...z);
      const ex = z.map((v) => Math.exp(v - m));
      const sum = ex[0] + ex[1] + ex[2] + ex[3];
      for (let k = 0; k < 4; k++) {
        const g = ex[k] / sum - (k === y ? 1 : 0);
        const row = k * FEATURE_SIZE;
        for (const f of on) w[row + f] -= step * (g + l2 * w[row + f]);
      }
    }
  }
  return w;
}

function predict(w: Float64Array, on: number[]): number {
  const z = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) for (const f of on) z[k] += w[k * FEATURE_SIZE + f];
  return argmax(z);
}

function trainAll(set: Row[], l2: number, epochs: number): Float64Array[] {
  const feats = set.map(feat);
  return MODEL_PARTS.map((_, p) => fit(set.map((r, i) => ({ on: feats[i], y: r.gold[p] })), l2, epochs));
}

function score(models: Float64Array[] | null, set: Row[]) {
  let same = 0;
  let near = 0;
  let n = 0;
  const perPart = MODEL_PARTS.map(() => 0);
  for (const r of set) {
    const reads = ruleReads(r.t);
    const on = features(r.t, reads);
    MODEL_PARTS.forEach((part, p) => {
      const got = models ? predict(models[p], on) : reads[part].score;
      n++;
      if (got === r.gold[p]) {
        same++;
        perPart[p]++;
      }
      if (Math.abs(got - r.gold[p]) <= 1) near++;
    });
  }
  return { exact: same / n, withinOne: near / n, perPart: perPart.map((c) => c / set.length), n };
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

// Pick the strength of the L2 penalty by five-fold cross-validation inside the training set
// only; the held-out briefs play no part in any choice.
let best = { l2: 0.001, epochs: 40, exact: 0 };
for (const l2 of [0.00003, 0.0001, 0.0003]) {
  for (const epochs of [15, 30]) {
    let total = 0;
    for (let fold = 0; fold < 5; fold++) {
      const tr = train.filter((_, i) => i % 5 !== fold);
      const va = train.filter((_, i) => i % 5 === fold);
      total += score(trainAll(tr, l2, epochs), va).exact;
    }
    const exact = total / 5;
    console.log(`  cross-validation  l2=${l2}  epochs=${epochs}  ${pct(exact)}`);
    if (exact > best.exact) best = { l2, epochs, exact };
  }
}

const models = trainAll(train, best.l2, best.epochs);
const rulesHeld = score(null, heldOut);
const modelHeld = score(models, heldOut);
const rulesCheck = score(null, check);
const modelCheck = score(models, check);

const lines = [
  `Trained on ${train.length} briefs; ${heldOut.length} held out and never trained on; second check on ${check.length} separate briefs.`,
  `Chosen by cross-validation inside the training set: l2=${best.l2}, epochs=${best.epochs} (${pct(best.exact)}).`,
  '',
  'Agreement with the labels on the seven parts the model scores (Order is worked out by rule from these):',
  `  held-out ${heldOut.length}:   rules alone ${pct(rulesHeld.exact)} exact, ${pct(rulesHeld.withinOne)} within one   |   trained engine ${pct(modelHeld.exact)} exact, ${pct(modelHeld.withinOne)} within one`,
  `  separate ${check.length}:    rules alone ${pct(rulesCheck.exact)} exact, ${pct(rulesCheck.withinOne)} within one   |   trained engine ${pct(modelCheck.exact)} exact, ${pct(modelCheck.withinOne)} within one`,
  '',
  'By part, trained engine, held-out:',
  ...MODEL_PARTS.map((p, i) => `  ${p.padEnd(8)} ${pct(modelHeld.perPart[i]).padStart(6)}   (rules alone ${pct(rulesHeld.perPart[i])})`),
  'By language, trained engine, held-out:',
  ...['en', 'hi', 'bn'].map((l) => {
    const s = score(models, heldOut.filter((r) => r.lang === l));
    return `  ${l}  ${pct(s.exact)} exact, ${pct(s.withinOne)} within one  (${s.n / MODEL_PARTS.length} briefs)`;
  }),
];
console.log(`\n${lines.join('\n')}`);

if (!dry) {
  // The shipped model is trained on every labelled brief; the figures above describe the
  // model trained without the held-out ones, which is the honest estimate.
  const final = trainAll(rows, best.l2, best.epochs);
  let max = 0;
  for (const w of final) for (const v of w) max = Math.max(max, Math.abs(v));
  const scale = max / 127;
  const packed = new Int8Array(MODEL_PARTS.length * 4 * FEATURE_SIZE);
  final.forEach((w, p) => w.forEach((v, i) => (packed[p * 4 * FEATURE_SIZE + i] = Math.round(v / scale))));
  const model: Model = {
    version: `engine-${new Date().toISOString().slice(0, 10)}`,
    hashSize: HASH_SIZE,
    featureSize: FEATURE_SIZE,
    scale,
    weights: Buffer.from(packed.buffer).toString('base64'),
    trainedOn: rows.length,
    heldOut: { briefs: heldOut.length, exact: Number(modelHeld.exact.toFixed(4)), withinOne: Number(modelHeld.withinOne.toFixed(4)) },
  };
  writeFileSync(join(here, '..', 'shared', 'model.ts'), `// Written by eval/train.ts. Do not edit by hand.\nimport type { Model } from './features.ts';\n\nexport const MODEL: Model = ${JSON.stringify(model)};\n`);
  writeFileSync(join(here, 'report-engine.txt'), `${new Date().toISOString()}\n${lines.join('\n')}\n`);
  console.log(`\nWrote shared/model.ts (${(JSON.stringify(model).length / 1024).toFixed(0)} KB) and eval/report-engine.txt`);
}
