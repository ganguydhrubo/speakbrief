import { NOT_SAID } from './types.ts';

// Collapse whitespace and fold case so a quote can be matched against the transcript
// even when the model changed spacing, capitals or curly quotes. Nothing else is forgiven.
export function normalise(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function trimEdges(s: string): string {
  return s.replace(/^[\s"'.,;:!?।…-]+|[\s"'.,;:!?।…-]+$/g, '');
}

export function isNotSaid(quote: string): boolean {
  return normalise(quote) === NOT_SAID || quote.trim() === '';
}

// True only when the quote is an exact piece of the transcript.
export function quoteIsVerbatim(quote: string, transcript: string): boolean {
  const q = normalise(trimEdges(quote));
  if (q.length < 2) return false;
  return normalise(transcript).includes(q);
}

// Returns the piece of the transcript exactly as the learner said it (their capitals and
// spacing), or null when the quote is not in the transcript.
export function recoverQuote(quote: string, transcript: string): string | null {
  const q = normalise(trimEdges(quote));
  if (q.length < 2) return null;
  // Build a normalised copy of the transcript with a map back to the original positions.
  const src = transcript.normalize('NFC');
  let norm = '';
  const map: number[] = [];
  let lastWasSpace = true;
  for (let i = 0; i < src.length; i++) {
    let ch = src[i];
    if (/\s/.test(ch)) {
      if (lastWasSpace) continue;
      ch = ' ';
      lastWasSpace = true;
    } else {
      lastWasSpace = false;
      if (ch === '‘' || ch === '’') ch = "'";
      if (ch === '“' || ch === '”') ch = '"';
    }
    const lower = ch.toLowerCase();
    // Keep one output character per input character so the map stays aligned.
    norm += lower.length === 1 ? lower : ch;
    map.push(i);
  }
  const at = norm.indexOf(q);
  if (at < 0) return null;
  const start = map[at];
  const end = map[at + q.length - 1] + 1;
  return src.slice(start, end);
}

const FILLERS: Record<string, RegExp> = {
  en: /\b(?:um+|uh+|er+m?|ah+|hmm+|you know|i mean|sort of|kind of|basically|actually|like,)\s*,?\s*/gi,
  hi: /(?:^|\s)(?:उम+|अम+|हम्म+|मतलब|वो क्या है|यानी कि)(?=\s|,|$),?/g,
  bn: /(?:^|\s)(?:উম+|আম+|হুম+|মানে|ইয়ে|ওই যে)(?=\s|,|$),?/g,
};

// The text the learner sees: filler sounds and stammered repeats removed.
// Scoring never uses this; it uses what was really said.
export function cleanForDisplay(transcript: string, locale = 'en'): string {
  const lang = locale.slice(0, 2).toLowerCase();
  let s = transcript;
  s = s.replace(FILLERS.en, ' ');
  if (FILLERS[lang] && lang !== 'en') s = s.replace(FILLERS[lang], ' ');
  // "I I want", "the the report": drop an immediate repeat of the same word or pair of words.
  s = s.replace(/(^|\s)(\S+(?:\s+\S+)?)(?:\s+\2)+(?=\s|[.,!?]|$)/giu, '$1$2');
  s = s.replace(/\s+([.,!?])/g, '$1').replace(/\s+/g, ' ').trim();
  if (s.length > 0) s = s[0].toUpperCase() + s.slice(1);
  return s;
}

export function wordCount(s: string): number {
  const t = s.trim();
  return t === '' ? 0 : t.split(/\s+/).length;
}
