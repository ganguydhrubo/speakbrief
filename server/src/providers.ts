import { localCoach } from '../../shared/localCoach.ts';
import type { CoachRequest } from '../../shared/types.ts';

// The one place a model is chosen. To change the model, change PROVIDER (and its key) in the
// Worker's settings; nothing else in the server or the app knows which model answered.
export type Provider = {
  name: string;
  // Returns the model's raw text reply, which should be one JSON object.
  complete(system: string, user: string, req: CoachRequest): Promise<string>;
};

export type ProviderEnv = {
  PROVIDER?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
};

export class ProviderError extends Error {}

const TIMEOUT_MS = 25_000;

async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new ProviderError(`model replied ${res.status}`);
  return res.json();
}

function groq(env: ProviderEnv): Provider {
  const model = env.GROQ_MODEL || 'openai/gpt-oss-120b';
  return {
    name: `groq:${model}`,
    async complete(system, user) {
      const data = (await postJson(
        'https://api.groq.com/openai/v1/chat/completions',
        { authorization: `Bearer ${env.GROQ_API_KEY}` },
        {
          model,
          temperature: 0.2,
          max_completion_tokens: 2400,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        },
      )) as { choices?: { message?: { content?: string } }[] };
      const text = data.choices?.[0]?.message?.content;
      if (!text) throw new ProviderError('empty reply');
      return text;
    },
  };
}

function gemini(env: ProviderEnv): Provider {
  const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  return {
    name: `gemini:${model}`,
    async complete(system, user) {
      const data = (await postJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        { 'x-goog-api-key': env.GEMINI_API_KEY ?? '' },
        {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 2400, responseMimeType: 'application/json' },
        },
      )) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
      if (!text) throw new ProviderError('empty reply');
      return text;
    },
  };
}

// The stand-in coach: the rule-based scorer from the app, so the whole server path can be run
// and tested before any key exists. It makes no result of its own.
const mock: Provider = {
  name: 'mock',
  async complete(_system, _user, req) {
    return JSON.stringify(localCoach(req));
  },
};

export function pickProvider(env: ProviderEnv): Provider {
  const want = (env.PROVIDER || '').toLowerCase();
  if (want === 'groq' && env.GROQ_API_KEY) return groq(env);
  if (want === 'gemini' && env.GEMINI_API_KEY) return gemini(env);
  if (want === '' && env.GROQ_API_KEY) return groq(env);
  if (want === '' && env.GEMINI_API_KEY) return gemini(env);
  return mock;
}
