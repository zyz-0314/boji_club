import { v4 as uuidv4 } from 'uuid';
import { activitySchema, type Activity, type ActivityDraft } from '../../models/activity';
import { getDb } from '../client';
import {
  ACTIVITY_INSERT_SQL,
  ACTIVITY_SELECT,
  ACTIVITY_UPDATE_SQL,
  activityUpdateValues,
  activityValues,
  rowToActivity,
  type ActivityRow,
} from '../mappers';
import { getDeviceId } from '../syncState';

export interface ActivityQuery {
  sport?: string;
  kind?: 'training' | 'race';
  from?: string;
  to?: string;
  search?: string;
  limit?: number;
}

export interface ActivityRepository {
  list(query?: ActivityQuery): Promise<Activity[]>;
  get(id: string): Promise<Activity | null>;
  create(draft: ActivityDraft): Promise<Activity>;
  update(id: string, patch: Partial<Activity>): Promise<Activity>;
  softDelete(id: string): Promise<void>;
}

function nowIso(): string {
  return new Date().toISOString();
}

async function getActivity(id: string): Promise<Activity | null> {
  const db = await getDb();
  const rows = await db.select<ActivityRow[]>(
    `${ACTIVITY_SELECT} WHERE id = ? AND deleted_at IS NULL`,
    [id],
  );
  return rows[0] ? rowToActivity(rows[0]) : null;
}

export const activityRepository: ActivityRepository = {
  async list(query = {}) {
    const db = await getDb();
    const where: string[] = ['deleted_at IS NULL'];
    const params: unknown[] = [];

    if (query.sport) {
      where.push('sport = ?');
      params.push(query.sport);
    }
    if (query.kind) {
      where.push('kind = ?');
      params.push(query.kind);
    }
    if (query.from) {
      where.push('start_at >= ?');
      params.push(query.from);
    }
    if (query.to) {
      where.push('start_at <= ?');
      params.push(query.to);
    }
    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      where.push('(title LIKE ? OR notes LIKE ?)');
      params.push(pattern, pattern);
    }

    let sql = `${ACTIVITY_SELECT} WHERE ${where.join(' AND ')} ORDER BY start_at DESC`;
    if (query.limit && query.limit > 0) {
      sql += ' LIMIT ?';
      params.push(query.limit);
    }

    const rows = await db.select<ActivityRow[]>(sql, params);
    return rows.map(rowToActivity);
  },

  async get(id) {
    return getActivity(id);
  },

  async create(draft) {
    const db = await getDb();
    const deviceId = await getDeviceId();
    const timestamp = nowIso();

    const activity: Activity = {
      ...draft,
      id: draft.id ?? uuidv4(),
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: undefined,
      schemaVersion: 1,
    };
    activitySchema.parse(activity);

    await db.execute(ACTIVITY_INSERT_SQL, activityValues(activity, deviceId));
    return activity;
  },

  async update(id, patch) {
    const db = await getDb();
    const deviceId = await getDeviceId();
    const current = await getActivity(id);
    if (!current) throw new Error(`Activity ${id} not found`);

    const next: Activity = {
      ...current,
      ...patch,
      id: current.id,
      createdAt: current.createdAt,
      schemaVersion: current.schemaVersion,
      updatedAt: nowIso(),
    };
    activitySchema.parse(next);

    await db.execute(ACTIVITY_UPDATE_SQL, activityUpdateValues(next, deviceId));
    return next;
  },

  async softDelete(id) {
    const db = await getDb();
    const deviceId = await getDeviceId();
    const timestamp = nowIso();
    await db.execute(
      `UPDATE activities
       SET deleted_at = ?, updated_at = ?, device_id = ?, sync_dirty = 1
       WHERE id = ? AND deleted_at IS NULL`,
      [timestamp, timestamp, deviceId, id],
    );
  },
};
