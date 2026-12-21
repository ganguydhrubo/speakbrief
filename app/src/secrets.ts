import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// The two secrets the app holds, both in the phone's encrypted store and nowhere else:
// the account session token, and the learner's own AI key if they connected one.
const SESSION = 'speakbrief.session';
const AI_KEY = 'speakbrief.aikey';

const memory: Record<string, string | null> = { [SESSION]: null, [AI_KEY]: null };
let loaded: Promise<void> | null = null;

export function loadSecrets(): Promise<void> {
  loaded ??= (async () => {
    if (Platform.OS === 'web') return;
    for (const k of [SESSION, AI_KEY]) {
      try {
        memory[k] = await SecureStore.getItemAsync(k);
      } catch {
        memory[k] = null;
      }
    }
  })();
  return loaded;
}

async function put(k: string, v: string | null): Promise<void> {
  memory[k] = v;
  if (Platform.OS === 'web') return;
  try {
    if (v === null) await SecureStore.deleteItemAsync(k);
    else await SecureStore.setItemAsync(k, v);
  } catch {
    // Kept in memory for this run; the learner is asked again next time.
  }
}

export const sessionToken = () => memory[SESSION];
export const setSessionToken = (v: string | null) => put(SESSION, v);
export const aiKey = () => memory[AI_KEY];
export const setAiKey = (v: string | null) => put(AI_KEY, v);
