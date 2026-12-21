import * as Speech from 'expo-speech';

// Reading aloud uses the phone's own voices. The default one is the flat, robotic one, so
// this picks the most natural English voice the phone has: enhanced quality first, and a
// network voice ahead of a local one because those sound closest to a person.
let best: Promise<string | undefined> | null = null;

function rank(v: Speech.Voice, region: string): number {
  const id = v.identifier.toLowerCase();
  let n = 0;
  if (v.quality === Speech.VoiceQuality.Enhanced) n += 4;
  if (id.includes('network')) n += 2;
  if (v.language.toLowerCase().replace('_', '-') === region) n += 1;
  return n;
}

export function bestEnglishVoice(region = 'en-us'): Promise<string | undefined> {
  best ??= Speech.getAvailableVoicesAsync()
    .then((all) => {
      const english = all.filter((v) => v.language.toLowerCase().startsWith('en'));
      english.sort((a, b) => rank(b, region) - rank(a, region));
      return english[0]?.identifier;
    })
    .catch(() => undefined);
  return best;
}

// Speaks in the best voice. A network voice fails with no connection, so one failure falls
// back to the phone's default voice before giving up.
export async function readAloud(text: string, done: () => void) {
  const voice = await bestEnglishVoice();
  const base = { language: 'en-US', rate: 0.92, pitch: 1.0, onDone: done, onStopped: done };
  Speech.speak(text, {
    ...base,
    voice,
    onError: () => {
      if (voice) Speech.speak(text, { ...base, onError: done });
      else done();
    },
  });
}
