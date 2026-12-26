import type { ReactNode } from 'react';

/**
 * 全局 Provider 占位。
 * 后续在这里挂载主题、i18n（已在 core/i18n 初始化）、Toast 与数据查询缓存。
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
