import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/cn';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'default';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Keep a sheet underneath from closing with the same press.
      event.stopPropagation();
      onCancelRef.current();
    };
    document.addEventListener('keydown', onKey, true);
    document.body.style.overflow = 'hidden';
    (tone === 'danger' ? cancelRef : confirmRef).current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, tone]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-5"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={onCancel}
        className="absolute inset-0"
        style={{ backgroundColor: 'var(--scrim)' }}
      />
      <div
        className={cn(
          'relative w-full border border-border bg-[var(--glass)] backdrop-blur-[20px] backdrop-saturate-150 pb-[env(safe-area-inset-bottom,0px)]',
          'rounded-t-[2px] sm:max-w-[360px] sm:rounded-[2px] sm:pb-0',
          'animate-[dialog-in_150ms_cubic-bezier(0.2,0,0,1)]',
        )}
      >
        <div className="px-4 pb-3 pt-3.5">
          <h2 id={titleId} className="text-[13.5px] font-semibold text-text">
            {title}
          </h2>
          {description && (
            <p className="mt-1.5 text-[12px] leading-relaxed text-text-2">{description}</p>
          )}
        </div>
        <div className="flex justify-end gap-1.5 border-t border-border-soft px-3 py-2.5">
          <button ref={cancelRef} type="button" className="btn-secondary" onClick={onCancel}>
            {cancelLabel ?? t('common.cancel')}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={cn(
              'btn focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1',
              tone === 'danger'
                ? 'bg-danger text-bg hover:opacity-90 focus-visible:outline-danger'
                : 'bg-accent text-bg hover:bg-accent-hover focus-visible:outline-accent',
            )}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
      <style>{`@keyframes dialog-in { from { transform: translateY(6px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }`}</style>
    </div>,
    document.body,
  );
}
