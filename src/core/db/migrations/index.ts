export type { Migration } from './types';
export { initMigration } from './001_init';

import { initMigration } from './001_init';
import type { Migration } from './types';

/** Ordered by version; migrations are append-only once shipped. */
export const migrations: Migration[] = [initMigration];
