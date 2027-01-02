import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/cn';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function Sheet({ open, onClose, title, children, footer }: SheetProps) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={onClose}
        className="absolute inset-0"
        style={{ backgroundColor: 'var(--scrim)' }}
      />
      <div
        className={cn(
          'relative flex max-h-[100dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[2px] border border-border pb-[env(safe-area-inset-bottom,0px)] sm:max-h-[calc(100dvh_-_2.5rem)] sm:rounded-[2px] sm:pb-0',
          'bg-[var(--glass)] shadow-sheet backdrop-blur-[20px] backdrop-saturate-150',
          'sm:rounded-[2px]',
          'animate-[sheet-in_150ms_cubic-bezier(0.2,0,0,1)]',
        )}
      >
        <div className="flex shrink-0 justify-center pt-2 sm:hidden">
          <div className="h-[3px] w-8 rounded-full bg-border" />
        </div>
        <div className="flex shrink-0 items-center justify-between border-b border-border-soft px-4 py-2.5">
          <h2 className="text-[13.5px] font-semibold text-text">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="touch-target flex h-8 w-8 items-center justify-center rounded-md text-text-2 hover:bg-surface-2 hover:text-text"
          >
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>
        <div className="min-h-0 max-h-[70vh] overflow-y-auto px-4 py-3">{children}</div>
        {footer && <div className="shrink-0 border-t border-border-soft px-4 py-2.5">{footer}</div>}
      </div>
      <style>{`@keyframes sheet-in { from { transform: translateY(8px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }`}</style>
    </div>
  );
}
