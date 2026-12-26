import { GithubClient, GithubError } from './client';
import { buildTarget, isLocalOnly, parseRepoInput } from './config';
import {
  LocalSyncStore,
  SYNC_CONFIG_KEY,
  SYNC_TOKEN_KEY,
  browserStorage,
  type StorageLike,
} from './localStore';
import { SyncEngine } from './service';
import type {
  GithubRequest,
  GithubResponse,
  GithubTransport,
  SyncConfig,
  SyncErrorCode,
  SyncOutcome,
} from './types';

export const GITHUB_API_BASE = 'https://api.github.com';
/** Debounce local changes before pushing, like the desktop app's backup. */
export const PUSH_DEBOUNCE_MS = 30_000;
/** Pull at most this often while the app stays open. */
export const PERIODIC_PULL_MS = 60 * 60 * 1000;
/** How often local stores are scanned for changes. */
export const CHANGE_CHECK_MS = 3_000;

export interface BrowserSyncStatus {
  enabled: boolean;
  localOnly: boolean;
  hasToken: boolean;
  syncing: boolean;
  repo: string;
  branch: string;
  prefix: string;
  lastPullAt?: string;
  lastPushAt?: string;
  error?: SyncErrorCode;
  conflicts: number;
  encryptionAvailable: false;
}

export interface TestConnectionResult {
  ok: boolean;
  error?: SyncErrorCode;
  repoName?: string;
  branch?: string;
  isPrivate?: boolean;
}

export interface RestoreOutcome {
  ok: boolean;
  error?: SyncErrorCode;
  pulled?: number;
  conflicts?: number;
}

const DEFAULT_CONFIG: SyncConfig = { enabled: false, repo: '', branch: 'main', prefix: '' };

export function loadSyncConfig(storage: StorageLike | null = browserStorage()): SyncConfig {
  if (!storage) return { ...DEFAULT_CONFIG };
  try {
    const raw = storage.getItem(SYNC_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<SyncConfig>;
    return {
      enabled: parsed.enabled === true,
      repo: typeof parsed.repo === 'string' ? parsed.repo : '',
      branch: typeof parsed.branch === 'string' && parsed.branch.trim() ? parsed.branch : 'main',
      prefix: typeof parsed.prefix === 'string' ? parsed.prefix : '',
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

/**
 * Saves config. Changing repo, branch or prefix resets the sync cursor so the
 * next run compares everything against the new target.
 */
export function saveSyncConfig(
  patch: Partial<SyncConfig>,
  storage: StorageLike | null = browserStorage(),
): SyncConfig {
  const previous = loadSyncConfig(storage);
  const next: SyncConfig = {
    ...previous,
    ...patch,
    branch: (patch.branch ?? previous.branch).trim() || 'main',
    prefix: (patch.prefix ?? previous.prefix).trim(),
    repo: (patch.repo ?? previous.repo).trim(),
  };
  if (storage) {
    try {
      storage.setItem(SYNC_CONFIG_KEY, JSON.stringify(next));
    } catch {
      // ignore storage failures
    }
  }
  const targetChanged =
    previous.repo.trim() !== next.repo ||
    previous.branch.trim() !== next.branch ||
    previous.prefix.trim() !== next.prefix;
  if (targetChanged) new LocalSyncStore(storage).resetCursor();
  return next;
}

export function getSyncToken(storage: StorageLike | null = browserStorage()): string | null {
  if (!storage) return null;
  try {
    const token = storage.getItem(SYNC_TOKEN_KEY)?.trim();
    return token ? token : null;
  } catch {
    return null;
  }
}

export function hasSyncToken(storage: StorageLike | null = browserStorage()): boolean {
  return getSyncToken(storage) !== null;
}

export function setSyncToken(token: string, storage: StorageLike | null = browserStorage()): boolean {
  if (!storage) return false;
  const trimmed = token.trim();
  if (!trimmed) return false;
  try {
    storage.setItem(SYNC_TOKEN_KEY, trimmed);
    return true;
  } catch {
    return false;
  }
}

export function clearSyncToken(storage: StorageLike | null = browserStorage()): void {
  try {
    storage?.removeItem?.(SYNC_TOKEN_KEY);
  } catch {
    // ignore
  }
}

/**
 * Talks to the GitHub REST API from the browser. The token lives only in this
 * device's localStorage for the preview build; it is never exported or synced.
 */
export function createFetchTransport(token: string, base = GITHUB_API_BASE): GithubTransport {
  return {
    async send(request: GithubRequest): Promise<GithubResponse> {
      try {
        const response = await fetch(`${base}${request.path}`, {
          method: request.method,
          headers: {
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            Authorization: `Bearer ${token}`,
            ...(request.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          },
          body: request.body !== undefined ? JSON.stringify(request.body) : undefined,
        });
        const text = await response.text();
        let body: unknown = null;
        if (text) {
          try {
            body = JSON.parse(text);
          } catch {
            body = text;
          }
        }
        return { status: response.status, body };
      } catch (error) {
        return { status: 0, body: error instanceof Error ? error.message : String(error) };
      }
    },
  };
}

function errorCode(error: unknown): SyncErrorCode {
  if (error instanceof GithubError) return error.code;
  return 'unknown';
}

export const SYNC_APPLIED_EVENT = 'boji:sync-applied';

/**
 * Browser-side sync orchestrator: follows the same shape as the desktop todo
 * backup (debounced push on change, periodic pull, explicit restore/test,
 * status listeners) while delegating merge rules to SyncEngine.
 */
class BrowserSyncService {
  private readonly store = new LocalSyncStore();
  private started = false;
  private busy = false;
  private lastError: SyncErrorCode | undefined;
  private listeners = new Set<(status: BrowserSyncStatus) => void>();
  private checkTimer: ReturnType<typeof setInterval> | null = null;
  private pullTimer: ReturnType<typeof setInterval> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPullAttempt = 0;

  start(): void {
    if (this.started) return;
    this.started = true;
    const meta = this.store.meta();
    const lastPull = meta.state['github.lastPullAt'];
    this.lastPullAttempt = lastPull ? Date.parse(lastPull) || 0 : 0;

    void this.checkLocalChanges(true);
    this.checkTimer = setInterval(() => void this.checkLocalChanges(false), CHANGE_CHECK_MS);
    this.pullTimer = setInterval(() => void this.maybePeriodicPull(), 60_000);

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => void this.maybePeriodicPull());
      window.addEventListener('focus', () => void this.maybePeriodicPull());
    }

    void this.onStartup();
  }

  private async onStartup(): Promise<void> {
    const config = loadSyncConfig();
    if (!this.canSync(config)) return;
    const lastPull = this.store.meta().state['github.lastPullAt'];
    const stale = !lastPull || Date.now() - (Date.parse(lastPull) || 0) >= PERIODIC_PULL_MS;
    if (stale) {
      await this.syncNow();
    } else {
      await this.pushOnly();
    }
  }

  private canSync(config: SyncConfig = loadSyncConfig()): boolean {
    return config.enabled && !isLocalOnly(config) && hasSyncToken();
  }

  private createEngine(): SyncEngine {
    return new SyncEngine({
      getConfig: () => loadSyncConfig(),
      hasToken: () => hasSyncToken(),
      store: this.store,
      transport: createFetchTransport(getSyncToken() ?? ''),
      onStatus: () => {
        // detailed status is rebuilt in status(); this only keeps the engine alive
      },
    });
  }

  async status(): Promise<BrowserSyncStatus> {
    const config = loadSyncConfig();
    const meta = this.store.meta();
    return {
      enabled: config.enabled,
      localOnly: isLocalOnly(config),
      hasToken: hasSyncToken(),
      syncing: this.busy,
      repo: config.repo,
      branch: config.branch,
      prefix: config.prefix,
      lastPullAt: meta.state['github.lastPullAt'],
      lastPushAt: meta.state['github.lastPushAt'],
      ...(this.lastError ? { error: this.lastError } : {}),
      conflicts: meta.conflicts.length,
      encryptionAvailable: false,
    };
  }

  subscribe(listener: (status: BrowserSyncStatus) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private async publish(): Promise<void> {
    const status = await this.status();
    for (const listener of this.listeners) listener(status);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('boji:sync-status', { detail: status }));
    }
  }

  private setBusy(value: boolean): void {
    this.busy = value;
    void this.publish();
  }

  private async checkLocalChanges(first: boolean): Promise<void> {
    const changed = await this.store.detectChanges();
    if (first || changed === 0) return;
    const config = loadSyncConfig();
    if (!this.canSync(config) || this.busy) return;
    this.schedulePush();
  }

  private schedulePush(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.pushOnly();
    }, PUSH_DEBOUNCE_MS);
  }

  private async pushOnly(): Promise<SyncOutcome> {
    if (!this.canSync()) return { ok: false, error: 'disabled' };
    return this.runPush();
  }

  private async runPush(): Promise<SyncOutcome> {
    if (this.busy) return { ok: false, error: 'busy' };
    this.setBusy(true);
    try {
      await this.store.detectChanges();
      const engine = this.createEngine();
      const outcome = await engine.push();
      this.lastError = outcome.ok ? undefined : outcome.error;
      if (outcome.ok && outcome.pulled > 0) this.notifyApplied();
      return outcome;
    } finally {
      this.setBusy(false);
      this.lastPullAttempt = Date.now();
    }
  }

  /** Manual "sync now": pull, merge and push anything dirty. */
  async syncNow(): Promise<SyncOutcome> {
    if (!loadSyncConfig().enabled) return { ok: false, error: 'disabled' };
    if (isLocalOnly(loadSyncConfig())) return { ok: false, error: 'local-only' };
    if (!hasSyncToken()) return { ok: false, error: 'no-token' };
    return this.runPush();
  }

  /** Explicit restore: pull only, merging remote winners into local stores. */
  async restore(): Promise<RestoreOutcome> {
    if (!loadSyncConfig().enabled) return { ok: false, error: 'disabled' };
    if (isLocalOnly(loadSyncConfig())) return { ok: false, error: 'local-only' };
    if (!hasSyncToken()) return { ok: false, error: 'no-token' };
    if (this.busy) return { ok: false, error: 'busy' };
    this.setBusy(true);
    try {
      const engine = this.createEngine();
      const outcome = await engine.pull();
      if (!outcome.ok) {
        this.lastError = outcome.error;
        return { ok: false, error: outcome.error };
      }
      this.lastError = undefined;
      if (outcome.pulled > 0) this.notifyApplied();
      return { ok: true, pulled: outcome.pulled, conflicts: outcome.conflicts };
    } finally {
      this.setBusy(false);
      this.lastPullAttempt = Date.now();
    }
  }

  private async maybePeriodicPull(): Promise<void> {
    const config = loadSyncConfig();
    if (!this.canSync(config) || this.busy) return;
    if (Date.now() - this.lastPullAttempt < PERIODIC_PULL_MS) return;
    this.lastPullAttempt = Date.now();
    await this.restore();
  }

  private notifyApplied(): void {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SYNC_APPLIED_EVENT));
    }
  }

  async testConnection(): Promise<TestConnectionResult> {
    const config = loadSyncConfig();
    const token = getSyncToken();
    if (!config.enabled) return { ok: false, error: 'disabled' };
    if (isLocalOnly(config)) return { ok: false, error: 'local-only' };
    if (!token) return { ok: false, error: 'no-token' };
    if (!parseRepoInput(config.repo)) return { ok: false, error: 'invalid-config' };
    const target = buildTarget(config);
    if (!target) return { ok: false, error: 'invalid-config' };

    const client = new GithubClient(createFetchTransport(token), target);
    try {
      const repo = await client.getRepo();
      try {
        await client.listTree();
      } catch (error) {
        if (error instanceof GithubError && error.code === 'not-found') {
          return {
            ok: false,
            error: 'not-found',
            repoName: `${target.owner}/${target.repo}`,
            branch: target.branch,
            isPrivate: repo.private,
          };
        }
        throw error;
      }
      return {
        ok: true,
        repoName: `${target.owner}/${target.repo}`,
        branch: target.branch,
        isPrivate: repo.private,
      };
    } catch (error) {
      return { ok: false, error: errorCode(error) };
    }
  }

  /** Waits briefly for a scheduled push, so closing the tab does not drop it. */
  async flush(): Promise<void> {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
      await this.pushOnly();
    }
  }

  dispose(): void {
    if (this.checkTimer) clearInterval(this.checkTimer);
    if (this.pullTimer) clearInterval(this.pullTimer);
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.checkTimer = null;
    this.pullTimer = null;
    this.debounceTimer = null;
    this.started = false;
  }

  counts(): ReturnType<LocalSyncStore['counts']> {
    return this.store.counts();
  }

  /** Testing hooks */
  storeInstance(): LocalSyncStore {
    return this.store;
  }
}

export const syncService = new BrowserSyncService();

export function localDataCounts(storage: StorageLike | null = browserStorage()): ReturnType<LocalSyncStore['counts']> {
  return new LocalSyncStore(storage).counts();
}

