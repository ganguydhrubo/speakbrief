import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Localization from 'expo-localization';
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { freshState, type State } from './progress.ts';

const KEY = 'speakbrief.state.v1';

function load(): State {
  const coachUrl = (Constants.expoConfig?.extra?.coachUrl as string | undefined) ?? '';
  const locale = Localization.getLocales()[0]?.languageTag ?? 'en-US';
  try {
    const raw = Storage.getItemSync(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as State;
      if (saved.version === 1 && typeof saved.deviceId === 'string') {
        const base = freshState(saved.deviceId, locale, coachUrl);
        return { ...base, ...saved, settings: { ...base.settings, ...saved.settings } };
      }
    }
  } catch {
    // Unreadable data is treated as a first run rather than a crash.
  }
  return freshState(Crypto.randomUUID(), locale, coachUrl);
}

let state: State = load();
const listeners = new Set<() => void>();

export function getState(): State {
  return state;
}

export function setState(change: (s: State) => State): void {
  state = change(state);
  try {
    Storage.setItemSync(KEY, JSON.stringify(state));
  } catch {
    // The round still works if the save fails; it is tried again on the next change.
  }
  listeners.forEach((l) => l());
}

export function useStore<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pick(state),
  );
}

// "Erase my data": everything goes, including the device id.
export function eraseAll(): void {
  const coachUrl = (Constants.expoConfig?.extra?.coachUrl as string | undefined) ?? '';
  const locale = Localization.getLocales()[0]?.languageTag ?? 'en-US';
  try {
    Storage.removeItemSync(KEY);
  } catch {
    // Nothing to remove.
  }
  state = freshState(Crypto.randomUUID(), locale, coachUrl);
  listeners.forEach((l) => l());
}
