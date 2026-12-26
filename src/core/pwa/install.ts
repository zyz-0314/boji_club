import { create } from 'zustand';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

interface PwaInstallState {
  promptEvent: BeforeInstallPromptEvent | null;
  installed: boolean;
  install: () => Promise<InstallOutcome>;
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

export function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return isIos() && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

export const usePwaInstall = create<PwaInstallState>((set, get) => ({
  promptEvent: null,
  installed: isStandalone(),
  install: async () => {
    const event = get().promptEvent;
    if (!event) return 'unavailable';
    await event.prompt();
    const choice = await event.userChoice;
    set({
      promptEvent: null,
      installed: choice.outcome === 'accepted' ? true : get().installed,
    });
    return choice.outcome;
  },
}));

export function initPwaInstall() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    usePwaInstall.setState({ promptEvent: event as BeforeInstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => {
    usePwaInstall.setState({ installed: true, promptEvent: null });
  });
  window.matchMedia('(display-mode: standalone)').addEventListener('change', () => {
    usePwaInstall.setState({ installed: isStandalone() });
  });
  if (isStandalone()) usePwaInstall.setState({ installed: true });
}
