import clsx from 'clsx';

interface StatTileProps {
  label: string;
  value: string;
  hint?: string;
  framed?: boolean;
  tone?: 'default' | 'success' | 'warning' | 'danger';
  className?: string;
}

export function StatTile({
  label,
  value,
  hint,
  framed = false,
  tone = 'default',
  className,
}: StatTileProps) {
  const toneClass =
    tone === 'success'
      ? 'text-success'
      : tone === 'warning'
        ? 'text-warning'
        : tone === 'danger'
          ? 'text-danger'
          : 'text-text';
  if (framed) {
    return (
      <div className={clsx('tile', className)}>
        <span className={clsx('tile-value', toneClass)}>{value}</span>
        <span className="tile-label">{label}</span>
        {hint && <span className="text-[11px] text-text-3 num">{hint}</span>}
      </div>
    );
  }
  return (
    <div className={clsx('min-w-0', className)}>
      <div className="micro">{label}</div>
      <div
        className={clsx(
          'mt-1 text-[20px] font-semibold leading-tight tracking-[-0.01em] num',
          toneClass,
        )}
      >
        {value}
      </div>
      {hint && <div className="mt-0.5 text-[11px] text-text-3 num">{hint}</div>}
    </div>
  );
}
