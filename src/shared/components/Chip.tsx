import type { ButtonHTMLAttributes } from 'react';
import clsx from 'clsx';

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  dotColor?: string;
  tone?: 'default' | 'alert';
}

export function Chip({
  active,
  dotColor,
  tone = 'default',
  className,
  style,
  children,
  ...props
}: ChipProps) {
  const alertActive = active && tone === 'alert';
  return (
    <button
      {...props}
      type="button"
      className={clsx(
        'chip',
        alertActive
          ? 'border-[#E4572E] bg-[#E4572E] font-semibold text-[#14161A] hover:border-[#E4572E] hover:text-[#14161A]'
          : active && 'chip-active',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      style={{
        ...style,
        ...(active && dotColor && !alertActive ? { borderColor: dotColor } : {}),
      }}
      aria-pressed={active}
    >
      {dotColor && !alertActive && (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: dotColor }}
          aria-hidden
        />
      )}
      {children}
    </button>
  );
}
