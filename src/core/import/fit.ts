import type { ActivityDraft } from '../models/activity';

/**
 * FIT 解析占位。实现时使用 @garmin/fitsdk 在客户端解析，
 * 映射到 ActivityDraft 并交给 Zod 校验与去重。
 * 见 docs/02-data/import-and-coros.md。
 */
export async function parseFit(_buffer: ArrayBuffer): Promise<ActivityDraft[]> {
  throw new Error('FIT parser not implemented');
}
