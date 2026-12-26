import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Database, Download, FileSpreadsheet, FileUp, Trash2 } from 'lucide-react';
import {
  BackupError,
  backupFileName,
  buildActivitiesCsv,
  buildBackupZip,
  clearLocalData,
  parseBackupZip,
  restoreBackup,
  type ImportMode,
  type ParsedBackup,
} from '@/core/backup/archive';
import { clearSyncToken } from '@/core/sync/browserSync';
import { PageHeader } from '@/shared/components/PageHeader';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { cn } from '@/shared/cn';

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function todayStamp(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
}

export function DataBackupPanel({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ParsedBackup | null>(null);
  const [note, setNote] = useState('');
  const [noteTone, setNoteTone] = useState<'ok' | 'error'>('ok');
  const [clearOpen, setClearOpen] = useState(false);
  const [removeToken, setRemoveToken] = useState(false);

  const say = (text: string, tone: 'ok' | 'error' = 'ok') => {
    setNote(text);
    setNoteTone(tone);
  };

  const exportZip = () => {
    const bytes = buildBackupZip();
    const copy = new Uint8Array(bytes);
    downloadBlob(new Blob([copy], { type: 'application/zip' }), backupFileName());
    say(t('settings.backupExportDone'));
  };

  const exportCsv = () => {
    const csv = buildActivitiesCsv();
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `boji-activities-${todayStamp()}.csv`);
    say(t('settings.csvExportDone'));
  };

  const onPickFile = async (file: File | undefined) => {
    if (!file) return;
    setNote('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const backup = parseBackupZip(bytes);
      setPending(backup);
    } catch (error) {
      if (error instanceof BackupError && error.code === 'newer-version') {
        say(t('settings.backupImportNewer'), 'error');
      } else {
        say(t('settings.backupImportInvalid'), 'error');
      }
    }
    if (fileInput.current) fileInput.current.value = '';
  };

  const applyImport = (mode: ImportMode) => {
    if (!pending) return;
    const result = restoreBackup(window.localStorage, pending, mode);
    setPending(null);
    say(
      t('settings.backupImportDone', {
        activities: result.activities,
        plans: result.plans,
        sessions: result.planSessions,
      }),
    );
    setTimeout(() => window.location.reload(), 700);
  };

  const confirmClear = () => {
    clearLocalData(window.localStorage, removeToken);
    if (removeToken) clearSyncToken();
    setClearOpen(false);
    say(t('settings.clearDataDone'));
    setTimeout(() => window.location.reload(), 500);
  };

  return (
    <div className="pb-6">
      <PageHeader title={t('settings.data')} description={t('settings.dataDesc')} back onBack={onBack} />

      <section className="mb-5">
        <h2 className="micro mb-1.5 px-1">{t('settings.backupExportGroup')}</h2>
        <div className="panel divide-y divide-border-soft px-3.5">
          <button
            type="button"
            onClick={exportZip}
            className="flex w-full items-center gap-2.5 py-3 text-left"
          >
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-surface-2 text-text-2">
              <Download size={13} strokeWidth={1.8} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-medium text-text">{t('settings.exportBackup')}</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-text-3">
                {t('settings.exportBackupDesc')}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="flex w-full items-center gap-2.5 py-3 text-left"
          >
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-surface-2 text-text-2">
              <FileSpreadsheet size={13} strokeWidth={1.8} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-medium text-text">{t('settings.exportCsv')}</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-text-3">
                {t('settings.exportCsvDesc')}
              </span>
            </span>
          </button>
        </div>
      </section>

      <section className="mb-5">
        <h2 className="micro mb-1.5 px-1">{t('settings.backupImportGroup')}</h2>
        <div className="panel divide-y divide-border-soft px-3.5">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="flex w-full items-center gap-2.5 py-3 text-left"
          >
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-surface-2 text-text-2">
              <FileUp size={13} strokeWidth={1.8} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-medium text-text">{t('settings.importBackup')}</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-text-3">
                {t('settings.importBackupDesc')}
              </span>
            </span>
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => void onPickFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => setClearOpen(true)}
            className="flex w-full items-center gap-2.5 py-3 text-left"
          >
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-danger/10 text-danger">
              <Trash2 size={13} strokeWidth={1.8} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-medium text-danger">{t('settings.clearData')}</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-text-3">
                {t('settings.clearDataDesc')}
              </span>
            </span>
          </button>
        </div>
      </section>

      {note && (
        <p
          role="status"
          className={cn('px-1 text-[11.5px]', noteTone === 'error' ? 'text-danger' : 'text-success')}
        >
          {note}
        </p>
      )}

      <p className="mt-3 flex items-start gap-1.5 px-1 text-[11px] text-text-3">
        <Database size={13} strokeWidth={1.8} className="mt-px shrink-0" />
        {t('settings.backupSecretNote')}
      </p>

      {pending && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-5" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={() => setPending(null)}
            className="absolute inset-0"
            style={{ backgroundColor: 'var(--scrim)' }}
          />
          <div className="relative w-full border border-border bg-[var(--glass)] backdrop-blur-[20px] backdrop-saturate-150 rounded-t-[2px] sm:max-w-[380px] sm:rounded-[2px]">
            <div className="px-4 pb-3 pt-3.5">
              <h2 className="text-[13.5px] font-semibold text-text">{t('settings.backupImportTitle')}</h2>
              <p className="mt-1.5 text-[12px] leading-relaxed text-text-2">
                {t('settings.backupImportSummary', {
                  activities: pending.manifest.counts.activities,
                  plans: pending.manifest.counts.plans,
                  exportedAt: pending.manifest.exportedAt
                    ? new Date(pending.manifest.exportedAt).toLocaleString()
                    : '—',
                })}
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-text-3">
                {t('settings.backupImportModeHint')}
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-1.5 border-t border-border-soft px-3 py-2.5">
              <button type="button" className="btn-secondary" onClick={() => setPending(null)}>
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="btn bg-danger text-bg hover:opacity-90"
                onClick={() => applyImport('overwrite')}
              >
                {t('settings.backupOverwrite')}
              </button>
              <button type="button" className="btn-primary" onClick={() => applyImport('merge')}>
                {t('settings.backupMerge')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={clearOpen}
        title={t('settings.clearDataTitle')}
        description={
          <span className="block">
            <span className="block">{t('settings.clearDataConfirm')}</span>
            <label className="mt-2 flex items-center gap-2 text-[12px] text-text-2">
              <input
                type="checkbox"
                checked={removeToken}
                onChange={(e) => setRemoveToken(e.target.checked)}
              />
              {t('settings.clearDataRemoveToken')}
            </label>
          </span>
        }
        confirmLabel={t('settings.clearData')}
        onConfirm={confirmClear}
        onCancel={() => setClearOpen(false)}
      />
    </div>
  );
}
