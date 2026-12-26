import { Moon } from 'lucide-react';
import type { SessionType, SportType } from '@/core/models';
import { SportIcon } from './SportIcon';

export function SessionIcon({
  sport,
  sessionType,
  size = 26,
}: {
  sport: SportType;
  sessionType?: SessionType;
  size?: number;
}) {
  if (sessionType === 'rest') {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded bg-surface-2 text-text-3"
        style={{ width: size, height: size }}
      >
        <Moon size={Math.round(size * 0.54)} strokeWidth={1.8} aria-hidden />
      </span>
    );
  }
  return <SportIcon sport={sport} size={size} />;
}
