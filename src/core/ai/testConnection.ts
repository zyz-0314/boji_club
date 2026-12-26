import type { CoachSettings } from '@/core/models/profile';

export type TestFailureCode =
  | 'missingBaseUrl'
  | 'missingModel'
  | 'missingKey'
  | 'unauthorized'
  | 'rateLimited'
  | 'timeout'
  | 'network'
  | 'badResponse'
  | 'http';

export interface TestResult {
  ok: boolean;
  latencyMs: number;
  model?: string;
  code?: TestFailureCode;
  status?: number;
  detail?: string;
}

const TIMEOUT_MS = 20_000;

function stripSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function providerFamily(provider: string): 'openai' | 'anthropic' | 'gemini' {
  if (provider === 'anthropic') return 'anthropic';
  if (provider === 'gemini') return 'gemini';
  return 'openai';
}

function buildRequest(settings: CoachSettings): { url: string; init: RequestInit } {
  const base = stripSlash(settings.baseUrl ?? '');
  const model = settings.model ?? '';
  const key = settings.apiKey ?? '';

  switch (providerFamily(settings.provider)) {
    case 'anthropic':
      return {
        url: `${base}/v1/messages`,
        init: {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': key,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify({
            model,
            max_tokens: 8,
            messages: [{ role: 'user', content: 'ping' }],
          }),
        },
      };
    case 'gemini':
      return {
        url: `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
        init: {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: 'ping' }] }] }),
        },
      };
    default:
      return {
        url: `${base}/chat/completions`,
        init: {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(key ? { authorization: `Bearer ${key}` } : {}),
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: 'ping' }],
            max_tokens: 8,
            temperature: 0,
            stream: false,
          }),
        },
      };
  }
}

async function readModel(response: Response, family: string): Promise<string | undefined> {
  try {
    const body = (await response.json()) as Record<string, unknown>;
    const name = family === 'gemini' ? body.modelVersion : body.model;
    return typeof name === 'string' ? name : undefined;
  } catch {
    return undefined;
  }
}

async function readDetail(response: Response): Promise<string | undefined> {
  try {
    const text = (await response.text()).trim();
    if (!text) return undefined;
    try {
      const body = JSON.parse(text) as { error?: { message?: unknown } };
      const message = body.error?.message;
      if (typeof message === 'string') return message.slice(0, 240);
    } catch {
      // Not JSON — fall back to the raw body.
    }
    return text.slice(0, 240);
  } catch {
    return undefined;
  }
}

export async function testConnection(settings: CoachSettings): Promise<TestResult> {
  const family = providerFamily(settings.provider);
  const needsKey = settings.provider !== 'ollama';

  if (!settings.baseUrl?.trim()) return { ok: false, latencyMs: 0, code: 'missingBaseUrl' };
  if (!settings.model?.trim()) return { ok: false, latencyMs: 0, code: 'missingModel' };
  if (needsKey && !settings.apiKey?.trim()) return { ok: false, latencyMs: 0, code: 'missingKey' };

  const { url, init } = buildRequest(settings);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const startedAt = performance.now();

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const latencyMs = Math.round(performance.now() - startedAt);

    if (!response.ok) {
      const code: TestFailureCode =
        response.status === 401 || response.status === 403
          ? 'unauthorized'
          : response.status === 429
            ? 'rateLimited'
            : 'http';
      return { ok: false, latencyMs, status: response.status, code, detail: await readDetail(response) };
    }

    if (!response.body) return { ok: true, latencyMs };
    const model = await readModel(response, family);
    return { ok: true, latencyMs, model };
  } catch (error) {
    const latencyMs = Math.round(performance.now() - startedAt);
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { ok: false, latencyMs, code: 'timeout' };
    }
    return {
      ok: false,
      latencyMs,
      code: 'network',
      detail: error instanceof Error ? error.message : undefined,
    };
  } finally {
    clearTimeout(timer);
  }
}
