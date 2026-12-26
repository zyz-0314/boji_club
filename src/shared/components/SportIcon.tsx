import { Bike, Dumbbell, Flag, Footprints, Mountain, Volleyball, Activity } from 'lucide-react';
import type { SportType } from '@/core/models';

const SPORT_META: Record<SportType, { icon: typeof Footprints; colorVar: string }> = {
  running: { icon: Footprints, colorVar: '--sport-running' },
  football: { icon: Volleyball, colorVar: '--sport-football' },
  referee: { icon: Flag, colorVar: '--sport-football' },
  strength: { icon: Dumbbell, colorVar: '--sport-strength' },
  cycling: { icon: Bike, colorVar: '--sport-other' },
  hiking: { icon: Mountain, colorVar: '--sport-other' },
  other: { icon: Activity, colorVar: '--sport-other' },
};

interface SportIconProps {
  sport: SportType;
  size?: number;
  plate?: boolean;
}

export function sportColorVar(sport: SportType): string {
  return SPORT_META[sport].colorVar;
}

export function SportIcon({ sport, size = 26, plate = false }: SportIconProps) {
  const { icon: Icon, colorVar } = SPORT_META[sport];
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[2px]"
      style={{
        width: size,
        height: size,
        color: plate ? 'var(--bg)' : `var(${colorVar})`,
        backgroundColor: plate
          ? `var(${colorVar})`
          : `color-mix(in srgb, var(${colorVar}) 10%, transparent)`,
      }}
    >
      <Icon size={Math.round(size * 0.54)} strokeWidth={1.8} aria-hidden />
    </span>
  );
}
