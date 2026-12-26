import { v4 as uuidv4 } from 'uuid';
import { getDb } from './client';

const DEVICE_ID_KEY = 'github.deviceId';

let cachedDeviceId: string | null = null;

/** Stable per-install id used for record writes and conflict tie-breaks. */
export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;

  const db = await getDb();
  const rows = await db.select<{ value: string }[]>(
    'SELECT value FROM sync_state WHERE key = ?',
    [DEVICE_ID_KEY],
  );
  const existing = rows[0]?.value;
  if (existing) {
    cachedDeviceId = existing;
    return existing;
  }

  const id = uuidv4();
  await db.execute('INSERT OR IGNORE INTO sync_state (key, value) VALUES (?, ?)', [
    DEVICE_ID_KEY,
    id,
  ]);
  const stored = await db.select<{ value: string }[]>(
    'SELECT value FROM sync_state WHERE key = ?',
    [DEVICE_ID_KEY],
  );
  cachedDeviceId = stored[0]?.value ?? id;
  return cachedDeviceId;
}

export async function getSyncState(key: string): Promise<string | null> {
  const db = await getDb();
  const rows = await db.select<{ value: string }[]>(
    'SELECT value FROM sync_state WHERE key = ?',
    [key],
  );
  return rows[0]?.value ?? null;
}

export async function setSyncState(key: string, value: string | null): Promise<void> {
  const db = await getDb();
  if (value === null) {
    await db.execute('DELETE FROM sync_state WHERE key = ?', [key]);
    return;
  }
  await db.execute(
    `INSERT INTO sync_state (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value],
  );
}

/** Tests that swap the database must drop the cached id. */
export function resetDeviceIdCache(): void {
  cachedDeviceId = null;
}
