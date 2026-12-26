import type { AthleteProfile, CoachSettings, UiPreferences } from '../../models/profile';
import { normalizeProfile } from '../../profile/normalize';
import { getDb } from '../client';
import { getDeviceId } from '../syncState';

export interface ProfileRepository {
  getProfile(): Promise<AthleteProfile>;
  saveProfile(profile: AthleteProfile): Promise<void>;
  getCoachSettings(): Promise<CoachSettings>;
  saveCoachSettings(settings: CoachSettings): Promise<void>;
  getUiPreferences(): Promise<UiPreferences>;
}

const PROFILE_ID = 'self';

interface ProfileRow {
  profile_json: string;
  coach_json: string;
}

function parse<T>(value: string | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function readLocal(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

async function readRow(): Promise<ProfileRow | null> {
  const db = await getDb();
  const rows = await db.select<ProfileRow[]>(
    'SELECT profile_json, coach_json FROM athlete_profile WHERE id = ?',
    [PROFILE_ID],
  );
  return rows[0] ?? null;
}

export const profileRepository: ProfileRepository = {
  async getProfile() {
    const row = await readRow();
    return normalizeProfile(parse<unknown>(row?.profile_json, undefined));
  },

  async saveProfile(profile) {
    const db = await getDb();
    const deviceId = await getDeviceId();
    const timestamp = new Date().toISOString();
    const next: AthleteProfile = {
      ...normalizeProfile(profile),
      schemaVersion: 2,
      updatedAt: timestamp,
    };
    await db.execute(
      `INSERT INTO athlete_profile (id, profile_json, coach_json, updated_at, device_id, sync_dirty)
       VALUES (?, ?, '{}', ?, ?, 1)
       ON CONFLICT(id) DO UPDATE SET
         profile_json = excluded.profile_json,
         updated_at = excluded.updated_at,
         device_id = excluded.device_id,
         sync_dirty = 1`,
      [PROFILE_ID, JSON.stringify(next), timestamp, deviceId],
    );
  },

  async getCoachSettings() {
    const row = await readRow();
    return parse<CoachSettings>(row?.coach_json, { provider: '' });
  },

  async saveCoachSettings(settings) {
    const db = await getDb();
    const deviceId = await getDeviceId();
    const timestamp = new Date().toISOString();
    await db.execute(
      `INSERT INTO athlete_profile (id, profile_json, coach_json, updated_at, device_id, sync_dirty)
       VALUES (?, '{}', ?, ?, ?, 1)
       ON CONFLICT(id) DO UPDATE SET
         coach_json = excluded.coach_json,
         updated_at = excluded.updated_at,
         device_id = excluded.device_id,
         sync_dirty = 1`,
      [PROFILE_ID, JSON.stringify(settings), timestamp, deviceId],
    );
  },

  async getUiPreferences() {
    const theme = readLocal('boji.theme');
    const language = readLocal('boji.language');
    const improvement = readLocal('boji.showImprovement');

    return {
      theme: theme === 'light' || theme === 'dark' ? theme : 'system',
      language: language === 'zh' || language === 'en' ? language : 'zh',
      showImprovementBlock: improvement === null ? true : improvement !== '0',
    };
  },
};
