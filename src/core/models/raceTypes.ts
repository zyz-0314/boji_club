import type { SportType } from './activity';

export interface RaceTypeOption {
  key: string;
  sport: SportType;
  labelZh: string;
  labelEn: string;
  defaultOrder: number;
  builtin: boolean;
  useCount: number;
  lastUsedAt?: string;
  manualOrder?: number;
  hidden?: boolean;
}

type BuiltinRaceType = Omit<RaceTypeOption, 'builtin' | 'useCount'>;

export const BUILTIN_RACE_TYPES: BuiltinRaceType[] = [
  { key: 'track_800m', sport: 'running', labelZh: '800 米', labelEn: '800 m', defaultOrder: 10 },
  { key: 'track_1500m', sport: 'running', labelZh: '1500 米', labelEn: '1500 m', defaultOrder: 20 },
  { key: 'track_3000m', sport: 'running', labelZh: '3000 米', labelEn: '3000 m', defaultOrder: 30 },
  { key: 'road_5k', sport: 'running', labelZh: '5 公里', labelEn: '5 km', defaultOrder: 40 },
  { key: 'road_10k', sport: 'running', labelZh: '10 公里', labelEn: '10 km', defaultOrder: 50 },
  { key: 'half_marathon', sport: 'running', labelZh: '半程马拉松', labelEn: 'Half Marathon', defaultOrder: 60 },
  { key: 'marathon', sport: 'running', labelZh: '全程马拉松', labelEn: 'Marathon', defaultOrder: 70 },
  { key: 'ultra', sport: 'running', labelZh: '超级马拉松', labelEn: 'Ultra Marathon', defaultOrder: 80 },
  { key: 'cross_country', sport: 'running', labelZh: '越野跑', labelEn: 'Trail / Cross Country', defaultOrder: 90 },
  { key: 'other', sport: 'running', labelZh: '其他', labelEn: 'Other', defaultOrder: 999 },
  { key: 'football_5v5', sport: 'football', labelZh: '五人制', labelEn: '5-a-side', defaultOrder: 10 },
  { key: 'football_9v9', sport: 'football', labelZh: '九人制', labelEn: '9-a-side', defaultOrder: 20 },
  { key: 'football_8v8', sport: 'football', labelZh: '八人制', labelEn: '8-a-side', defaultOrder: 30 },
  { key: 'football_11v11', sport: 'football', labelZh: '十一人制', labelEn: '11-a-side', defaultOrder: 40 },
  { key: 'futsal', sport: 'football', labelZh: '室内五人制', labelEn: 'Futsal', defaultOrder: 50 },
  { key: 'other', sport: 'football', labelZh: '其他', labelEn: 'Other', defaultOrder: 999 },
  { key: 'referee_5v5', sport: 'referee', labelZh: '五人制', labelEn: '5-a-side', defaultOrder: 10 },
  { key: 'referee_8v8', sport: 'referee', labelZh: '八人制', labelEn: '8-a-side', defaultOrder: 20 },
  { key: 'referee_11v11', sport: 'referee', labelZh: '十一人制', labelEn: '11-a-side', defaultOrder: 30 },
];

export function raceTypesForSport(sport: SportType): BuiltinRaceType[] {
  return BUILTIN_RACE_TYPES.filter((r) => r.sport === sport);
}
