const MINUTE = 60;
const HOUR = 3600;

export function formatDuration(sec: number): string {
  if (sec < HOUR) {
    const m = Math.floor(sec / MINUTE);
    const s = Math.round(sec % MINUTE);
    return `${m}:${String(s).padStart(2, '0')}`;
  }
  const h = Math.floor(sec / HOUR);
  const m = Math.floor((sec % HOUR) / MINUTE);
  const s = Math.round(sec % MINUTE);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDistance(meters: number | undefined): string {
  if (meters == null) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatPace(secPerKm: number | undefined): string {
  if (secPerKm == null) return '—';
  const m = Math.floor(secPerKm / MINUTE);
  const s = Math.round(secPerKm % MINUTE);
  return `${m}'${String(s).padStart(2, '0')}"/km`;
}

export function formatDurationLong(sec: number): string {
  const h = Math.floor(sec / HOUR);
  const m = Math.round((sec % HOUR) / MINUTE);
  return h > 0 ? `${h} ${'h'} ${m} ${'min'}` : `${m} ${'min'}`;
}

export function computeLoad(rpe: number | undefined, durationSec: number): number | undefined {
  if (rpe == null) return undefined;
  return Math.round((rpe * durationSec) / MINUTE);
}

/** 健身没有时长，用组数与 RPE 估算负荷，保证小训练在热力图上仍有颜色。 */
export function computeStrengthLoad(
  rpe: number | undefined,
  totalSets: number | undefined,
): number | undefined {
  if (!totalSets || totalSets <= 0) return undefined;
  return Math.round((rpe ?? 5) * totalSets * 2);
}

export function formatDay(iso: string, language?: string): string {
  return new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-US', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(iso));
}

export function formatDayLong(iso: string, language?: string): string {
  const locale = language === 'zh' ? 'zh-CN' : 'en-US';
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(date);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
  return `${day} · ${weekday}`;
}

export function formatWeekday(dateOnly: string, language?: string): string {
  const locale = language === 'zh' ? 'zh-CN' : 'en-US';
  const date = new Date(`${dateOnly}T00:00:00`);
  const day = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(date);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
  return `${day} · ${weekday}`;
}
