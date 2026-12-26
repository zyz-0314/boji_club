import type { ActivityDraft } from '../models/activity';

/** TCX 解析占位，使用 fast-xml-parser 映射 Activities / Trackpoint。 */
export async function parseTcx(_text: string): Promise<ActivityDraft[]> {
  throw new Error('TCX parser not implemented');
}
