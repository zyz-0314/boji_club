import type { ActivityDraft } from '../models/activity';

/** COROS 活动 → ActivityDraft 映射占位。 */
export function mapCorosActivity(_raw: unknown): ActivityDraft {
  throw new Error('COROS mapping not implemented');
}
