import type { ActivityDraft } from '../models/activity';

/** GPX 解析占位，使用 fast-xml-parser 映射 trkpt / wpt。 */
export async function parseGpx(_text: string): Promise<ActivityDraft[]> {
  throw new Error('GPX parser not implemented');
}
