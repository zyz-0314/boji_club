import type { SyncConfig, SyncTarget } from './types';

/** Trims a user-entered folder into `boji/club` or `''`. */
export function normalizePrefix(prefix: string): string {
  return prefix.trim().replace(/^\/+|\/+$/g, '');
}

/**
 * Accepts `owner/repo`, a github.com URL, or an SSH remote and returns the
 * two parts GitHub's API needs. Anything else is rejected rather than guessed.
 */
export function parseRepoInput(input: string): { owner: string; repo: string } | null {
  let value = input.trim();
  if (!value) return null;

  value = value.replace(/^git@github\.com:/i, '');
  value = value.replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '');
  value = value.split(/[?#]/)[0] ?? '';
  value = value.replace(/\.git$/i, '').replace(/\/+$/, '');

  const parts = value.split('/').filter(Boolean);
  if (parts.length !== 2) return null;

  const [owner, repo] = parts;
  const valid = /^[A-Za-z0-9_.-]+$/;
  if (!owner || !repo || !valid.test(owner) || !valid.test(repo)) return null;

  return { owner, repo };
}

export function buildTarget(config: SyncConfig): SyncTarget | null {
  const parsed = parseRepoInput(config.repo);
  if (!parsed) return null;
  return {
    ...parsed,
    branch: config.branch.trim() || 'main',
    prefix: normalizePrefix(config.prefix),
  };
}

/** Repository blank means the app is intentionally local-only. */
export function isLocalOnly(config: SyncConfig): boolean {
  return !config.repo.trim();
}
