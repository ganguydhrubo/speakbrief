import { buildSystemPrompt, buildUserPrompt } from './prompt.ts';
import type { CoachRequest, CoachResponse } from './types.ts';
import { extractJson, validateCoachResponse, wantedSkills } from './validate.ts';

// One way to call any AI model for coaching. The server uses it with the owner's key; the app
// uses it with a learner's own key, straight from the phone to the provider.

export type AiKind = 'openai' | 'anthropic' | 'gemini';

export type AiConnection = {
  // How the provider's API is shaped: OpenAI-style chat completions, Anthropic messages, or Gemini.
  kind: AiKind;
  baseUrl: string;
  model: string;
  key: string;
};

export type AiPreset = { id: string; name: string; kind: AiKind; baseUrl: string; defaultModel: string; keyPage: string; free: boolean };

// Presets the app offers. Base URLs and the Groq and Gemini model names were read from the
// providers' own documents on 21 Dec 2026. Where defaultModel is empty the app asks the
// provider for its model list and the learner picks.
export const AI_PRESETS: AiPreset[] = [
  { id: 'groq', name: 'Groq', kind: 'openai', baseUrl: 'https://api.groq.com/openai/v1', defaultModel: 'openai/gpt-oss-120b', keyPage: 'https://console.groq.com/keys', free: true },
  { id: 'gemini', name: 'Google Gemini', kind: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', defaultModel: 'gemini-3.5-flash-lite', keyPage: 'https://aistudio.google.com/apikey', free: true },
  { id: 'openrouter', name: 'OpenRouter', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: '', keyPage: 'https://openrouter.ai/settings/keys', free: true },
  { id: 'openai', name: 'OpenAI', kind: 'openai', baseUrl: 'https://api.openai.com/v1', defaultModel: '', keyPage: 'https://platform.openai.com/api-keys', free: false },
  { id: 'anthropic', name: 'Claude (Anthropic)', kind: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', defaultModel: 'claude-haiku-5-5', keyPage: 'https://console.anthropic.com/settings/keys', free: false },
  { id: 'xai', name: 'Grok (xAI)', kind: 'openai', baseUrl: 'https://api.x.ai/v1', defaultModel: '', keyPage: 'https://console.x.ai', free: false },
  { id: 'mistral', name: 'Mistral', kind: 'openai', baseUrl: 'https://api.mistral.ai/v1', defaultModel: '', keyPage: 'https://console.mistral.ai/api-keys', free: false },
];

export class AiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

type Fetch = typeof fetch;

async function call(doFetch: Fetch, url: string, init: RequestInit, timeoutMs: number): Promise<unknown> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeoutMs);
  try {
    const res = await doFetch(url, { ...init, signal: stop.signal });
    if (!res.ok) throw new AiError(`model replied ${res.status}`, res.status);
    return await res.json();
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw new AiError('the model could not be reached');
  } finally {
    clearTimeout(timer);
  }
}

// Sends the two prompts and returns the model's raw text, which should be one JSON object.
export async function complete(c: AiConnection, system: string, user: string, doFetch: Fetch = fetch, timeoutMs = 25_000): Promise<string> {
  const base = c.baseUrl.replace(/\/+$/, '');
  let text: string | undefined;
  if (c.kind === 'anthropic') {
    const data = (await call(
      doFetch,
      `${base}/messages`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': c.key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: c.model, max_tokens: 2400, temperature: 0.2, system, messages: [{ role: 'user', content: user }] }),
      },
      timeoutMs,
    )) as { content?: { type?: string; text?: string }[] };
    text = data.content?.filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
  } else if (c.kind === 'gemini') {
    const data = (await call(
      doFetch,
      `${base}/models/${encodeURIComponent(c.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': c.key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 2400, responseMimeType: 'application/json' } }),
      },
      timeoutMs,
    )) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
  } else {
    const data = (await call(
      doFetch,
      `${base}/chat/completions`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${c.key}` },
        body: JSON.stringify({ model: c.model, temperature: 0.2, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
      },
      timeoutMs,
    )) as { choices?: { message?: { content?: string } }[] };
    text = data.choices?.[0]?.message?.content;
  }
  if (!text) throw new AiError('empty reply');
  return text;
}

// The model names a key can use, for the learner to pick from. OpenAI-style and Anthropic list
// under /models as { data: [{ id }] }; Gemini lists as { models: [{ name: "models/..." }] }.
export async function listModels(c: Omit<AiConnection, 'model'>, doFetch: Fetch = fetch): Promise<string[]> {
  const base = c.baseUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = c.kind === 'anthropic' ? { 'x-api-key': c.key, 'anthropic-version': '2023-06-01' } : c.kind === 'gemini' ? { 'x-goog-api-key': c.key } : { authorization: `Bearer ${c.key}` };
  const data = (await call(doFetch, `${base}/models`, { headers }, 15_000)) as { data?: { id?: string }[]; models?: { name?: string }[] };
  const ids = (data.data?.map((m) => m.id) ?? data.models?.map((m) => m.name?.replace(/^models\//, '')) ?? []).filter((x): x is string => typeof x === 'string' && x.length > 0);
  return [...new Set(ids)].sort();
}

// A whole coaching round with a model: ask, check the reply, ask once more if it was not
// acceptable. The same rules as the server: no quote that is not in the transcript survives.
export async function coachWith(c: AiConnection, req: CoachRequest, doFetch: Fetch = fetch): Promise<{ coach: CoachResponse; droppedQuotes: number }> {
  const system = buildSystemPrompt(req);
  const user = buildUserPrompt(req);
  const wanted = wantedSkills(req.mode, req.extraSkills);
  try {
    return validateCoachResponse(extractJson(await complete(c, system, user, doFetch)), req.transcript, wanted, true);
  } catch (first) {
    // A refused key or an empty allowance will not improve on a second try.
    if (first instanceof AiError && [401, 402, 403, 429].includes(first.status)) throw first;
    const why = first instanceof Error ? first.message : 'unknown';
    const again = `${user}\n\nYour last reply was not accepted (${why}). Reply again with the JSON object only. Every quote must be copied exactly from the transcript.`;
    return validateCoachResponse(extractJson(await complete(c, system, again, doFetch)), req.transcript, wanted, false);
  }
}
