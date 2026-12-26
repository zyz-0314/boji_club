import type { AthleteProfile } from '@/core/models/profile';
import { normalizeProfile } from './normalize';

const STORAGE_KEY = 'boji.profile';

export const EMPTY_PROFILE: AthleteProfile = { schemaVersion: 2 };

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadProfile(): AthleteProfile {
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_PROFILE;
    return normalizeProfile(JSON.parse(raw));
  } catch {
    return EMPTY_PROFILE;
  }
}

/** Persists a complete profile. Returns the stored copy, or null if storage failed. */
export function saveProfile(profile: AthleteProfile): AthleteProfile | null {
  const next: AthleteProfile = {
    ...profile,
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
  };
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}
