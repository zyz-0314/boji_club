import { createRequire } from 'node:module';
import { setDb, type SqlDatabase } from '../../src/core/db/client';
import { runMigrations } from '../../src/core/db/migrations/runner';
import { resetDeviceIdCache } from '../../src/core/db/syncState';

// Vite does not know node:sqlite, so resolve it at runtime instead of importing it.
const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => {
    prepare(query: string): {
      run(...params: unknown[]): { changes: number | bigint };
      all(...params: unknown[]): unknown[];
    };
    exec(query: string): void;
  };
};

/** Bridges node:sqlite's synchronous API onto the app's async SqlDatabase. */
export async function createTestDb(): Promise<SqlDatabase> {
  const raw = new DatabaseSync(':memory:');

  const db: SqlDatabase = {
    async execute(query, params = []) {
      const result = raw.prepare(query).run(...(params as never[]));
      return { rowsAffected: Number(result.changes) };
    },
    async select<T>(query: string, params: unknown[] = []): Promise<T> {
      return raw.prepare(query).all(...(params as never[])) as T;
    },
  };

  setDb(db);
  resetDeviceIdCache();
  await runMigrations(db);
  return db;
}
