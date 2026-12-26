import type { ActivityDraft } from '../models/activity';

export interface CorosSyncResult {
  drafts: ActivityDraft[];
  cursor?: string;
}

export interface CorosProvider {
  testConnection(): Promise<boolean>;
  listActivities(since: string, cursor?: string): Promise<CorosSyncResult>;
}

/**
 * COROS MCP 客户端占位。
 * 传输方式、鉴权与工具清单待作者提供（docs/00-overview.md Q-01）。
 * 桌面端可走 stdio MCP，Android 仅 HTTP MCP，均经由 Rust 侧。
 */
export function createCorosProvider(_config: { endpoint: string; token: string }): CorosProvider {
  return {
    async testConnection() {
      throw new Error('COROS MCP not implemented');
    },
    async listActivities() {
      throw new Error('COROS MCP not implemented');
    },
  };
}
