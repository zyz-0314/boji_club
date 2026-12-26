import type { CoachSettings } from '@/core/models/profile';

const STORAGE_KEY = 'boji.coach';
/** Device-local secret, stored like the GitHub token — never synced or exported. */
export const API_KEY_STORAGE_KEY = 'boji.ai.apiKey';

export interface ProviderPreset {
  baseUrl: string;
  model: string;
}

export const PROVIDER_PRESETS: Record<string, ProviderPreset> = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  qwen: { baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  kimi: { baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  anthropic: { baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-5-5' },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash' },
  ollama: { baseUrl: 'http://localhost:11434/v1', model: 'llama3.1' },
};

export const DEFAULT_COACH_SETTINGS: CoachSettings = {
  provider: 'deepseek',
  ...PROVIDER_PRESETS.deepseek,
  temperature: 0.4,
  style: 'scientific',
  replyLength: 3,
  coachName: '',
  addressAs: '',
  persona: '',
  customInstructions: '',
  askWhenInsufficient: true,
  apiKey: '',
};

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadCoachSettings(): CoachSettings {
  const store = storage();
  if (!store) return { ...DEFAULT_COACH_SETTINGS };
  let parsed: Partial<CoachSettings> = {};
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (raw) parsed = JSON.parse(raw) as Partial<CoachSettings>;
  } catch {
    parsed = {};
  }

  let key = '';
  try {
    key = store.getItem(API_KEY_STORAGE_KEY) ?? '';
  } catch {
    key = '';
  }

  // Older builds kept the API key inside the settings JSON; move it out once.
  const legacyKey = typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  const { apiKey: _legacy, ...rest } = parsed;
  if (!key && legacyKey) {
    key = legacyKey;
    try {
      store.setItem(API_KEY_STORAGE_KEY, legacyKey);
      store.setItem(STORAGE_KEY, JSON.stringify(rest));
    } catch {
      // Migration is best-effort; the key still works for this read.
    }
  }

  return { ...DEFAULT_COACH_SETTINGS, ...rest, apiKey: key };
}

export function saveCoachSettings(settings: CoachSettings): void {
  const store = storage();
  if (!store) return;
  const { apiKey, ...rest } = settings;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(rest));
  } catch {
    // Private-mode storage failures must not break the form.
  }
  try {
    if (typeof apiKey === 'string') {
      const trimmed = apiKey.trim();
      if (trimmed) store.setItem(API_KEY_STORAGE_KEY, trimmed);
      else store.removeItem(API_KEY_STORAGE_KEY);
    }
  } catch {
    // Private-mode storage failures must not break the form.
  }
}

export function clearCoachApiKey(): void {
  try {
    storage()?.removeItem(API_KEY_STORAGE_KEY);
  } catch {
    // ignore
  }
}
