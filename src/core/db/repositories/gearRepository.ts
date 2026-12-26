import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../client';
import { getDeviceId } from '../syncState';

export interface GearItem {
  id: string;
  name: string;
  sport: string;
  distanceM: number;
  retiredAt?: string;
}

export interface GearRepository {
  list(): Promise<GearItem[]>;
  add(item: Omit<GearItem, 'id'>): Promise<GearItem>;
  retire(id: string): Promise<void>;
}

interface GearRow {
  id: string;
  name: string;
  sport: string;
  distance_m: number;
  retired_at: string | null;
}

function rowToGear(row: GearRow): GearItem {
  return {
    id: row.id,
    name: row.name,
    sport: row.sport,
    distanceM: row.distance_m,
    retiredAt: row.retired_at ?? undefined,
  };
}

export const gearRepository: GearRepository = {
  async list() {
    const db = await getDb();
    const rows = await db.select<GearRow[]>(
      `SELECT id, name, sport, distance_m, retired_at FROM gear_items
       ORDER BY (retired_at IS NOT NULL), created_at`,
    );
    return rows.map(rowToGear);
  },

  async add(item) {
    const db = await getDb();
    const deviceId = await getDeviceId();
    const timestamp = new Date().toISOString();
    const gear: GearItem = {
      ...item,
      id: uuidv4(),
      distanceM: item.distanceM ?? 0,
    };
    await db.execute(
      `INSERT INTO gear_items
        (id, name, sport, distance_m, retired_at, created_at, updated_at, device_id, sync_dirty)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        gear.id,
        gear.name,
        gear.sport,
        gear.distanceM,
        gear.retiredAt ?? null,
        timestamp,
        timestamp,
        deviceId,
      ],
    );
    return gear;
  },

  async retire(id) {
    const db = await getDb();
    const deviceId = await getDeviceId();
    const timestamp = new Date().toISOString();
    await db.execute(
      `UPDATE gear_items
       SET retired_at = ?, updated_at = ?, device_id = ?, sync_dirty = 1
       WHERE id = ? AND retired_at IS NULL`,
      [timestamp, timestamp, deviceId, id],
    );
  },
};
