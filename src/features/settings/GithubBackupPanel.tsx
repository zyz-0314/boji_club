import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, CloudDownload, CloudUpload, LoaderCircle, Plug, ShieldCheck } from 'lucide-react';
import {
  clearSyncToken,
  hasSyncToken,
  loadSyncConfig,
  saveSyncConfig,
  setSyncToken,
  syncService,
} from '@/core/sync/browserSync';
import type { SyncConfig } from '@/core/sync/types';
import { PageHeader } from '@/shared/components/PageHeader';
import { Field, TextInput } from '@/shared/components/Field';
import { SecretInput } from '@/shared/components/SecretInput';
import { cn } from '@/shared/cn';
import { useSyncStatus } from './useSyncStatus';

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="touch-target flex shrink-0 items-center justify-center rounded-md"
    >
      <span
        className={cn(
          'relative h-[18px] w-8 rounded-full border transition-colors duration-150 ease-standard',
          checked ? 'border-accent bg-accent' : 'border-border bg-surface-2',
        )}
      >
        <span
          className={cn(
            'absolute left-[2px] top-[2px] h-3 w-3 rounded-full border border-border bg-surface-raised transition-transform duration-150 ease-standard',
            checked ? 'translate-x-[14px]' : 'translate-x-0',
          )}
        />
      </span>
    </button>
  );
}

export function GithubBackupPanel({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const status = useSyncStatus();
  const [config, setConfig] = useState<SyncConfig>(() => loadSyncConfig());
  const [tokenDraft, setTokenDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [noteTone, setNoteTone] = useState<'ok' | 'error'>('ok');
  const [guideOpen, setGuideOpen] = useState(false);
  const [restoreArmed, setRestoreArmed] = useState(false);
  const restoreTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hasToken, setHasToken] = useState(() => hasSyncToken());

  useEffect(
    () => () => {
      if (restoreTimer.current) clearTimeout(restoreTimer.current);
    },
    [],
  );

  const say = (text: string, tone: 'ok' | 'error' = 'ok') => {
    setNote(text);
    setNoteTone(tone);
  };

  const errorText = (code?: string) =>
    code ? t(`settings.githubSyncErrors.${code}`, { defaultValue: t('settings.githubSyncErrors.unknown') }) : '';

  const update = (patch: Partial<SyncConfig>) => {
    const next = { ...config, ...patch };
    setConfig(next);
    const saved = saveSyncConfig(patch);
    if (saved.enabled && saved.repo.trim() && hasSyncToken()) {
      void syncService.syncNow();
    }
  };

  const saveToken = async () => {
    const value = tokenDraft.trim();
    if (!value || busy) return;
    setBusy(true);
    setNote('');
    try {
      if (!setSyncToken(value)) {
        say(errorText('unknown'), 'error');
        return;
      }
      setTokenDraft('');
      setHasToken(true);
      if (loadSyncConfig().enabled && config.repo.trim()) {
        const result = await syncService.testConnection();
        if (result.ok) {
          say(
            result.isPrivate === false
              ? t('settings.githubTestPublic')
              : t('settings.githubTokenSavedAndOk', {
                  repo: result.repoName ?? '',
                  branch: result.branch ?? '',
                }),
            result.isPrivate === false ? 'error' : 'ok',
          );
          void syncService.syncNow();
        } else {
          say(errorText(result.error), 'error');
        }
      } else {
        say(t('settings.githubTokenSaved'));
      }
    } finally {
      setBusy(false);
    }
  };

  const removeToken = () => {
    clearSyncToken();
    setHasToken(false);
    setNote('');
    say(t('settings.githubTokenCleared'));
  };

  const runTest = async () => {
    if (busy) return;
    setBusy(true);
    setNote('');
    try {
      const result = await syncService.testConnection();
      if (result.ok) {
        say(
          result.isPrivate === false
            ? t('settings.githubTestPublic')
            : t('settings.githubTestOk', {
                repo: result.repoName ?? '',
                branch: result.branch ?? '',
              }),
          result.isPrivate === false ? 'error' : 'ok',
        );
      } else {
        say(errorText(result.error), 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const runSync = async () => {
    if (busy) return;
    setBusy(true);
    setNote('');
    try {
      const result = await syncService.syncNow();
      if (result.ok) {
        say(
          t('settings.githubSyncDone', {
            pulled: result.pulled,
            pushed: result.pushed,
          }),
        );
      } else {
        say(errorText(result.error), 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (busy) return;
    if (!restoreArmed) {
      setRestoreArmed(true);
      if (restoreTimer.current) clearTimeout(restoreTimer.current);
      restoreTimer.current = setTimeout(() => setRestoreArmed(false), 5000);
      return;
    }
    setRestoreArmed(false);
    setBusy(true);
    setNote('');
    try {
      const result = await syncService.restore();
      if (result.ok) {
        say(
          t('settings.githubRestoreDone', {
            pulled: result.pulled ?? 0,
            conflicts: result.conflicts ?? 0,
          }),
        );
      } else {
        say(errorText(result.error), 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const enabled = config.enabled;
  const hasRepo = config.repo.trim().length > 0;
  const statusText = (() => {
    if (!enabled) return t('settings.githubDisabledState');
    if (!hasRepo) return t('settings.githubLocalOnly');
    if (!hasToken) return t('settings.githubNoToken');
    if (status?.syncing || busy) return t('settings.githubSyncing');
    if (status?.error) return t('settings.githubSyncFailed', { reason: errorText(status.error) });
    const at = status?.lastPushAt ?? status?.lastPullAt;
    if (at) {
      return t('settings.githubLast', { when: new Date(at).toLocaleString() });
    }
    return t('settings.githubNever');
  })();
  const statusIsError = Boolean(status?.error) && enabled && hasRepo && hasToken;

  return (
    <div className="pb-6">
      <PageHeader title={t('settings.githubBackup')} description={t('settings.githubBackupDesc')} back onBack={onBack} />

      <section className="mb-5">
        <div className="panel divide-y divide-border-soft px-3.5">
          <div className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-medium text-text">{t('settings.githubEnable')}</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-text-3">
                {t('settings.githubHint')}
              </span>
            </span>
            <Switch checked={enabled} onChange={(v) => update({ enabled: v })} label={t('settings.githubEnable')} />
          </div>
        </div>
      </section>

      {enabled && (
        <>
          {!hasRepo && (
            <div className="mb-3 flex items-start gap-1.5 rounded-md border border-border-soft bg-surface px-2.5 py-2 text-[11px] text-text-3">
              <ShieldCheck size={13} strokeWidth={1.8} className="mt-px shrink-0 text-success" />
              {t('settings.githubLocalOnlyNote')}
            </div>
          )}

          <section className="mb-5">
            <div className="panel px-3.5 py-3">
              <div className="grid grid-cols-1 gap-3">
                <Field label={t('settings.githubRepo')} hint={t('settings.githubRepoHint')}>
                  <TextInput
                    placeholder={t('settings.githubRepoPlaceholder')}
                    value={config.repo}
                    onChange={(e) => update({ repo: e.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('settings.githubBranch')}>
                    <TextInput
                      placeholder="main"
                      value={config.branch}
                      onChange={(e) => update({ branch: e.target.value })}
                    />
                  </Field>
                  <Field label={t('settings.githubPrefix')}>
                    <TextInput
                      placeholder={t('settings.githubPrefixPlaceholder')}
                      value={config.prefix}
                      onChange={(e) => update({ prefix: e.target.value })}
                    />
                  </Field>
                </div>
                <Field label={t('settings.githubToken')}>
                  <div className="flex gap-1.5">
                    <div className="min-w-0 flex-1">
                      <SecretInput
                        placeholder={hasToken ? t('settings.githubTokenSaved') : t('settings.githubTokenPlaceholder')}
                        value={tokenDraft}
                        onValueChange={setTokenDraft}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void saveToken();
                          }
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn-secondary shrink-0"
                      disabled={busy || !tokenDraft.trim()}
                      onClick={() => void saveToken()}
                    >
                      {t('settings.githubTokenSave')}
                    </button>
                    {hasToken && (
                      <button type="button" className="btn-ghost shrink-0" onClick={removeToken}>
                        {t('settings.githubTokenClear')}
                      </button>
                    )}
                  </div>
                </Field>
                <p className="text-[11px] leading-relaxed text-text-3">{t('settings.githubTokenRisk')}</p>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border-soft pt-3">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy || !hasRepo || !hasToken}
                  onClick={() => void runTest()}
                >
                  <Plug size={14} strokeWidth={1.8} />
                  {t('settings.githubTest')}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy || !hasRepo || !hasToken}
                  onClick={() => void runSync()}
                >
                  {busy ? (
                    <LoaderCircle size={14} strokeWidth={1.8} className="animate-spin" />
                  ) : (
                    <CloudUpload size={14} strokeWidth={1.8} />
                  )}
                  {busy ? t('settings.githubSyncing') : t('settings.githubSyncNow')}
                </button>
                <button
                  type="button"
                  className={cn('btn-secondary', restoreArmed && 'border-danger text-danger')}
                  disabled={busy || !hasRepo || !hasToken}
                  onClick={() => void restore()}
                >
                  <CloudDownload size={14} strokeWidth={1.8} />
                  {restoreArmed ? t('settings.githubRestoreConfirm') : t('settings.githubRestore')}
                </button>
              </div>
              {restoreArmed && (
                <p className="mt-1.5 text-[11px] text-text-3">{t('settings.githubRestoreHint')}</p>
              )}

              <div className="mt-3 border-t border-border-soft pt-3 text-[11.5px]">
                <p className={cn(statusIsError ? 'text-danger' : 'text-text-2')} role="status">
                  {statusText}
                </p>
                {(status?.conflicts ?? 0) > 0 && (
                  <p className="mt-1 text-[11px] text-text-3">
                    {t('settings.githubConflicts', { count: status?.conflicts ?? 0 })}
                  </p>
                )}
                {note && (
                  <p className={cn('mt-2 text-[11.5px]', noteTone === 'error' ? 'text-danger' : 'text-success')}>
                    {note}
                  </p>
                )}
              </div>
            </div>
          </section>
        </>
      )}

      <section className="mb-5">
        <div className="panel px-3.5 py-3">
          <button
            type="button"
            onClick={() => setGuideOpen((open) => !open)}
            aria-expanded={guideOpen}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <span className="text-[12.5px] font-medium text-text">{t('settings.githubGuideTitle')}</span>
            <ChevronDown
              size={14}
              strokeWidth={1.8}
              className={cn('shrink-0 text-text-3 transition-transform duration-150 ease-standard', guideOpen && 'rotate-180')}
            />
          </button>
          {guideOpen && (
            <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[11.5px] leading-relaxed text-text-2">
              <li>{t('settings.githubGuideStep1')}</li>
              <li>{t('settings.githubGuideStep2')}</li>
              <li>{t('settings.githubGuideStep3')}</li>
            </ol>
          )}
        </div>
      </section>

      <p className="px-1 text-[11px] text-text-3">{t('settings.githubFooterNote')}</p>
    </div>
  );
}
