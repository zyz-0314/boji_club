import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

interface PageHeaderProps {
  title: string;
  description?: string;
  meta?: string;
  back?: boolean;
  onBack?: () => void;
  actions?: ReactNode;
}

export function PageHeader({
  title,
  description,
  meta,
  back = false,
  onBack,
  actions,
}: PageHeaderProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  return (
    <header className="mb-5 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-1.5">
        {back && (
          <button
            type="button"
            onClick={onBack ?? (() => navigate(-1))}
            aria-label={t('common.back')}
            className="touch-target -ml-1.5 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
          >
            <ChevronLeft size={18} strokeWidth={1.8} />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="page-title line-clamp-2 break-words">{title}</h1>
          {meta && <p className="mt-0.5 text-[11px] text-text-3">{meta}</p>}
          {description && (
            <p className="mt-1 max-w-[64ch] text-small text-text-2">{description}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </header>
  );
}
