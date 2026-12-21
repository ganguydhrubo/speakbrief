import { ExpoSpeechRecognitionModule as Speech, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

export const MAX_SECONDS = 90;

export type SpeechProblem = 'micDenied' | 'noSpeech' | 'noRecogniser' | 'langMissing' | 'speechNet' | null;
export type SpeechStatus = 'idle' | 'starting' | 'listening';

const ON_DEVICE_SERVICE = 'com.google.android.as';

// Which languages this phone says it can listen in, and which it can do without a network.
// Android only answers this on version 13 and up; older phones return empty lists.
export async function phoneLocales(): Promise<{ locales: string[]; installed: string[] }> {
  try {
    const r = await Speech.getSupportedLocales(Platform.OS === 'android' ? { androidRecognitionServicePackage: ON_DEVICE_SERVICE } : {});
    return { locales: r.locales ?? [], installed: r.installedLocales ?? [] };
  } catch {
    return { locales: [], installed: [] };
  }
}

export async function canListenOnDevice(locale: string): Promise<boolean> {
  try {
    if (!Speech.supportsOnDeviceRecognition()) return false;
    if (Platform.OS !== 'android') return true;
    const { installed } = await phoneLocales();
    return installed.includes(locale);
  } catch {
    return false;
  }
}

function join(a: string, b: string): string {
  const x = a.trim();
  const y = b.trim();
  return x && y ? `${x} ${y}` : x || y;
}

// One spoken brief, up to 90 seconds. Android's recogniser stops by itself after a pause, so
// the hook starts it again and joins the pieces until the learner taps stop or time runs out.
export function useSpeech(locale: string) {
  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(MAX_SECONDS);
  const [level, setLevel] = useState(0);
  const [problem, setProblem] = useState<SpeechProblem>(null);
  const [onDevice, setOnDevice] = useState(false);

  const live = useRef({ wanted: false, committed: '', interim: '', endsAt: 0, silentRuns: 0, onDevice: false });
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const show = () => setTranscript(join(live.current.committed, live.current.interim));

  const begin = useCallback(() => {
    Speech.start({
      lang: locale,
      interimResults: true,
      continuous: true,
      addsPunctuation: true,
      requiresOnDeviceRecognition: live.current.onDevice,
      volumeChangeEventOptions: { enabled: true, intervalMillis: 120 },
      androidIntentOptions: { EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 4000, EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 4000 },
    });
  }, [locale]);

  const finish = useCallback(() => {
    live.current.wanted = false;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    live.current.committed = join(live.current.committed, live.current.interim);
    live.current.interim = '';
    show();
    setLevel(0);
    setStatus('idle');
  }, []);

  const stop = useCallback(() => {
    if (!live.current.wanted) return;
    live.current.wanted = false;
    try {
      Speech.stop();
    } catch {
      finish();
    }
  }, [finish]);

  const start = useCallback(
    async (keep = '') => {
      setProblem(null);
      if (!Speech.isRecognitionAvailable()) {
        setProblem('noRecogniser');
        return;
      }
      setStatus('starting');
      const permission = await Speech.requestPermissionsAsync();
      if (!permission.granted) {
        setProblem('micDenied');
        setStatus('idle');
        return;
      }
      const device = await canListenOnDevice(locale);
      setOnDevice(device);
      live.current = { wanted: true, committed: keep, interim: '', endsAt: Date.now() + MAX_SECONDS * 1000, silentRuns: 0, onDevice: device };
      setSecondsLeft(MAX_SECONDS);
      show();
      timer.current = setInterval(() => {
        const left = Math.max(0, Math.ceil((live.current.endsAt - Date.now()) / 1000));
        setSecondsLeft(left);
        if (left === 0) stop();
      }, 250);
      try {
        begin();
      } catch {
        setProblem('noRecogniser');
        finish();
      }
    },
    [begin, finish, locale, stop],
  );

  useSpeechRecognitionEvent('start', () => setStatus('listening'));

  useSpeechRecognitionEvent('result', (e) => {
    const text = e.results[0]?.transcript ?? '';
    if (text) live.current.silentRuns = 0;
    if (e.isFinal) {
      live.current.committed = join(live.current.committed, text);
      live.current.interim = '';
    } else {
      live.current.interim = text;
    }
    show();
  });

  useSpeechRecognitionEvent('volumechange', (e) => {
    // -2 (silence) to 10 (loud), mapped to 0..1.
    setLevel(Math.min(1, Math.max(0, (e.value + 2) / 12)));
  });

  useSpeechRecognitionEvent('error', (e) => {
    if (e.error === 'no-speech' || e.error === 'speech-timeout') {
      live.current.silentRuns++;
      return; // "end" follows and decides whether to listen again
    }
    if (e.error === 'aborted') return;
    live.current.wanted = false;
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setProblem('micDenied');
    else if (e.error === 'language-not-supported') setProblem('langMissing');
    else if (e.error === 'network') setProblem('speechNet');
    else if (e.error === 'audio-capture' || e.error === 'client' || e.error === 'busy' || e.error === 'unknown') setProblem(join(live.current.committed, live.current.interim) ? null : 'noSpeech');
  });

  useSpeechRecognitionEvent('end', () => {
    live.current.committed = join(live.current.committed, live.current.interim);
    live.current.interim = '';
    const timeLeft = live.current.endsAt - Date.now() > 1500;
    // Two silent runs in a row with nothing said: stop asking the room to speak.
    const gaveUp = live.current.silentRuns >= 2 && !live.current.committed;
    if (live.current.wanted && timeLeft && !gaveUp) {
      try {
        begin();
        return;
      } catch {
        // Falls through to finish.
      }
    }
    if (gaveUp) setProblem('noSpeech');
    finish();
  });

  useEffect(
    () => () => {
      live.current.wanted = false;
      if (timer.current) clearInterval(timer.current);
      try {
        Speech.abort();
      } catch {
        // Nothing was running.
      }
    },
    [],
  );

  const reset = useCallback((text = '') => {
    live.current.committed = text;
    live.current.interim = '';
    setTranscript(text);
    setProblem(null);
  }, []);

  return { status, transcript, secondsLeft, level, problem, onDevice, start, stop, reset };
}
