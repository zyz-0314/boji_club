import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  secondary?: ReactNode;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondary,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={
        compact
          ? 'flex flex-col items-center gap-2 px-4 py-8 text-center'
          : 'flex flex-col items-center gap-2.5 px-6 py-12 text-center'
      }
    >
      {Icon && (
        <span className="mb-0.5 inline-flex h-9 w-9 items-center justify-center rounded-md bg-surface-2 text-text-2">
          <Icon size={18} strokeWidth={1.8} />
        </span>
      )}
      <div className="text-[13px] font-semibold text-text">{title}</div>
      {description && (
        <p className="max-w-[44ch] text-[12.5px] leading-relaxed text-text-3">{description}</p>
      )}
      {(action || secondary) && (
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {action}
          {secondary}
        </div>
      )}
    </div>
  );
}
