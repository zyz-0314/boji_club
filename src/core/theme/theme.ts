import { create } from 'zustand';
import type { Language, ThemeMode } from '../models/profile';
import i18next, { setLanguage } from '../i18n';

const THEME_KEY = 'boji.theme';

function storedTheme(): ThemeMode {
  const v = localStorage.getItem(THEME_KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

export function applyTheme(mode: ThemeMode) {
  const resolved =
    mode === 'system'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : mode;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', resolved === 'dark' ? '#101216' : '#e9e8e3');
}

interface UiState {
  theme: ThemeMode;
  language: Language;
  setTheme: (mode: ThemeMode) => void;
  setLanguage: (lang: Language) => void;
}

export const useUiStore = create<UiState>((set) => ({
  theme: storedTheme(),
  language: i18next.language === 'en' ? 'en' : 'zh',
  setTheme: (mode) => {
    localStorage.setItem(THEME_KEY, mode);
    applyTheme(mode);
    set({ theme: mode });
  },
  setLanguage: (lang) => {
    setLanguage(lang);
    set({ language: lang });
  },
}));

export function initTheme() {
  const mode = storedTheme();
  applyTheme(mode);
  window
    .matchMedia('(prefers-color-scheme: dark)')
    .addEventListener('change', () => {
      if (storedTheme() === 'system') applyTheme('system');
    });
}
