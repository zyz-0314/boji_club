import { useEffect, useState } from 'react';

const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'number', 'tel', 'url', 'password']);
const MOBILE_QUERY = '(max-width: 1023px)';
// Browser chrome tweaks shrink the viewport by a few dozen px; a keyboard is much taller.
const KEYBOARD_MIN_HEIGHT = 120;

function isTextEntry(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return !el.disabled && !el.readOnly;
  if (el instanceof HTMLInputElement) {
    if (el.disabled || el.readOnly) return false;
    return el.type === '' || TEXT_INPUT_TYPES.has(el.type);
  }
  return el.isContentEditable;
}

export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const orientation = window.matchMedia('(orientation: portrait)');
    let focused = isTextEntry(document.activeElement);
    let baseline = window.innerHeight;

    const measure = () => {
      const vv = window.visualViewport;
      const shrunkByLayout = baseline - window.innerHeight;
      // resizes-visual (e.g. browser tabs) keeps innerHeight and shrinks visualViewport;
      // resizes-content (installed PWA) shrinks innerHeight itself.
      const occludedByVisual = vv ? window.innerHeight - vv.height : 0;
      const keyboardUp = Math.max(shrunkByLayout, occludedByVisual) > KEYBOARD_MIN_HEIGHT;
      setOpen(media.matches && focused && keyboardUp);
    };

    const refreshFocus = () => {
      focused = isTextEntry(document.activeElement);
      if (!focused) baseline = window.innerHeight;
      measure();
    };

    const onFocusIn = () => refreshFocus();
    const onFocusOut = () => {
      requestAnimationFrame(refreshFocus);
    };
    const onResize = () => {
      if (!isTextEntry(document.activeElement)) baseline = window.innerHeight;
      measure();
    };
    const onOrientationChange = () => {
      baseline = window.innerHeight;
      measure();
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    media.addEventListener('change', onResize);
    orientation.addEventListener('change', onOrientationChange);

    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      media.removeEventListener('change', onResize);
      orientation.removeEventListener('change', onOrientationChange);
    };
  }, []);

  return open;
}
