import type { SqlDatabase } from '../client';
import { migrations } from './index';

/**
 * Applies every migration above PRAGMA user_version, one transaction each.
 * Returns the schema version after the run.
 */
export async function runMigrations(database: SqlDatabase): Promise<number> {
  await database.execute('PRAGMA foreign_keys = ON');

  const rows = await database.select<{ user_version: number }[]>('PRAGMA user_version');
  let version = Number(rows[0]?.user_version ?? 0);

  const pending = [...migrations]
    .filter((migration) => migration.version > version)
    .sort((a, b) => a.version - b.version);

  for (const migration of pending) {
    await database.execute('BEGIN IMMEDIATE');
    try {
      for (const statement of migration.statements) {
        await database.execute(statement);
      }
      // PRAGMA does not accept bind parameters; the value is an internal integer.
      await database.execute(`PRAGMA user_version = ${migration.version}`);
      await database.execute('COMMIT');
      version = migration.version;
    } catch (error) {
      try {
        await database.execute('ROLLBACK');
      } catch {
        // Keep the migration failure, not the rollback failure.
      }
      throw error;
    }
  }

  return version;
}
