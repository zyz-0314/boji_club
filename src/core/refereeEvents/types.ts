export type RefereeEventFormat = '5v5' | '8v8' | '11v11';

export const REFEREE_EVENT_FORMATS: RefereeEventFormat[] = ['5v5', '8v8', '11v11'];

export interface RefereeEventFees {
  /** 五人制统一单场裁判费（第一、第二裁判相同）。 */
  single?: number;
  /** 八人制 / 十一人制：主裁判单场费用。 */
  main?: number;
  /** 八人制 / 十一人制：助理裁判单场费用。 */
  assistant?: number;
  /** 八人制 / 十一人制：第四官员单场费用。 */
  fourth?: number;
}

export interface RefereeEvent {
  id: string;
  name: string;
  venues?: string[];
  startDate?: string;
  endDate?: string;
  format: RefereeEventFormat;
  fees: RefereeEventFees;
  activityIds: string[];
  manualTotal?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  schemaVersion: 1;
}

export type RefereeEventDraft = Omit<
  RefereeEvent,
  'id' | 'createdAt' | 'updatedAt' | 'schemaVersion'
> & { id?: string };
