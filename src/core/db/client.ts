/**
 * Database access entry.
 *
 * The adapter is injected at startup (Tauri SQLite in the app, node:sqlite in
 * tests). Everything below this line stays driver-agnostic.
 */

export interface SqlDatabase {
  execute(query: string, bindValues?: unknown[]): Promise<{ rowsAffected: number }>;
  select<T>(query: string, bindValues?: unknown[]): Promise<T>;
}

let db: SqlDatabase | null = null;

export async function getDb(): Promise<SqlDatabase> {
  if (!db) {
    throw new Error(
      'Database is not initialized. Inject a SQLite adapter with setDb() before using repositories.',
    );
  }
  return db;
}

export function setDb(next: SqlDatabase | null) {
  db = next;
}

/**
 * Runs work inside BEGIN IMMEDIATE / COMMIT. SQLite has one writer, so callers
 * must not nest this; a rejected work block rolls back and rethrows.
 */
export async function transaction<T>(work: (database: SqlDatabase) => Promise<T>): Promise<T> {
  const database = await getDb();
  await database.execute('BEGIN IMMEDIATE');
  try {
    const result = await work(database);
    await database.execute('COMMIT');
    return result;
  } catch (error) {
    try {
      await database.execute('ROLLBACK');
    } catch {
      // The original failure is the useful one.
    }
    throw error;
  }
}
