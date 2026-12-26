import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import './index.css';
import './core/i18n';
import { initTheme } from './core/theme/theme';
import { initPwaInstall } from './core/pwa/install';
import { syncService } from './core/sync/browserSync';
import { router } from './app/router';
import { AppProviders } from './app/providers';

initTheme();
initPwaInstall();
syncService.start();
window.addEventListener('beforeunload', () => {
  void syncService.flush();
});

// A new service worker claims this page after a deploy, but the tab keeps running
// the old bundle until reloaded; reload once so updates land on the first reopen.
if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    window.location.reload();
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
);
