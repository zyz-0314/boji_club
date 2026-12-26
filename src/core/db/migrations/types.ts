import type { SqlDatabase } from '../client';

/**
 * A single schema version. Statements are executed in order inside one
 * transaction; never edit a released migration, add the next version instead.
 */
export interface Migration {
  version: number;
  name: string;
  statements: string[];
}

export type { SqlDatabase };
