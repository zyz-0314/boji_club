import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  API_KEY_STORAGE_KEY,
  clearCoachApiKey,
  loadCoachSettings,
  saveCoachSettings,
} from '../../src/core/ai/settings';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function install(): MemoryStorage {
  const store = new MemoryStorage();
  vi.stubGlobal('localStorage', store);
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AI coach settings storage', () => {
  it('keeps the API key in its own local key, outside synced coach settings', () => {
    const store = install();
    saveCoachSettings({
      provider: 'anthropic',
      style: 'direct',
      coachName: '老王',
      apiKey: 'sk-local-secret',
    });

    expect(store.getItem(API_KEY_STORAGE_KEY)).toBe('sk-local-secret');
    const rawCoach = store.getItem('boji.coach') ?? '';
    expect(rawCoach).toContain('"style":"direct"');
    expect(rawCoach).not.toContain('sk-local-secret');
    expect(rawCoach).not.toContain('apiKey');

    const loaded = loadCoachSettings();
    expect(loaded.apiKey).toBe('sk-local-secret');
    expect(loaded.style).toBe('direct');
  });

  it('preserves the stored key when saving settings without an apiKey field', () => {
    const store = install();
    store.setItem(API_KEY_STORAGE_KEY, 'sk-existing');
    saveCoachSettings({ provider: 'deepseek', style: 'concise' });
    expect(store.getItem(API_KEY_STORAGE_KEY)).toBe('sk-existing');
    expect(loadCoachSettings().style).toBe('concise');
  });

  it('removes the key when saved empty or cleared', () => {
    const store = install();
    saveCoachSettings({ provider: 'deepseek', apiKey: 'sk-x' });
    saveCoachSettings({ provider: 'deepseek', apiKey: '' });
    expect(store.getItem(API_KEY_STORAGE_KEY)).toBeNull();

    saveCoachSettings({ provider: 'deepseek', apiKey: 'sk-y' });
    clearCoachApiKey();
    expect(store.getItem(API_KEY_STORAGE_KEY)).toBeNull();
    expect(loadCoachSettings().apiKey).toBe('');
  });

  it('migrates a legacy key stored inside boji.coach', () => {
    const store = install();
    store.setItem(
      'boji.coach',
      JSON.stringify({ provider: 'openai', style: 'scientific', apiKey: 'sk-legacy' }),
    );
    const loaded = loadCoachSettings();
    expect(loaded.apiKey).toBe('sk-legacy');
    expect(store.getItem(API_KEY_STORAGE_KEY)).toBe('sk-legacy');
    expect(store.getItem('boji.coach')).not.toContain('sk-legacy');
  });

  it('reports save success and failure', () => {
    install();
    expect(saveCoachSettings({ provider: 'deepseek', apiKey: 'sk-1' })).toBe(true);
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    });
    expect(saveCoachSettings({ provider: 'deepseek' })).toBe(false);
  });
});
