import type { ReactNode } from 'react';

interface CitationChipProps {
  children: ReactNode;
  onClick?: () => void;
}

export function CitationChip({ children, onClick }: CitationChipProps) {
  const className =
    'inline-flex items-center rounded-[3px] bg-accent-muted px-1.5 py-px text-[11px] font-medium text-accent-text';
  if (!onClick) {
    return <span className={className}>{children}</span>;
  }
  return (
    <button type="button" onClick={onClick} className={`${className} hover:opacity-85`}>
      {children}
    </button>
  );
}
