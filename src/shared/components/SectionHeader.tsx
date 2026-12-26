import type { ReactNode } from 'react';
import { cn } from '@/shared/cn';

interface SectionHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function SectionHeader({ title, description, action, className }: SectionHeaderProps) {
  return (
    <div className={cn('mb-2.5 flex items-end justify-between gap-3', className)}>
      <div>
        <h2 className="section-title">{title}</h2>
        {description && <p className="mt-0.5 text-[11.5px] text-text-3">{description}</p>}
      </div>
      {action}
    </div>
  );
}
