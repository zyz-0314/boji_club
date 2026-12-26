import { useEffect, useState } from 'react';
import { syncService, type BrowserSyncStatus } from '@/core/sync/browserSync';

export function useSyncStatus(): BrowserSyncStatus | null {
  const [status, setStatus] = useState<BrowserSyncStatus | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void syncService.status().then((next) => {
        if (alive) setStatus(next);
      });
    };
    refresh();
    const unsubscribe = syncService.subscribe(refresh);
    window.addEventListener('boji:sync-status', refresh);
    return () => {
      alive = false;
      unsubscribe();
      window.removeEventListener('boji:sync-status', refresh);
    };
  }, []);

  return status;
}
