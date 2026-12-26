import type {
  GithubTransport,
  SyncErrorCode,
  SyncTarget,
} from './types';

export type GithubErrorCode = Extract<
  SyncErrorCode,
  'network' | 'unauthorized' | 'forbidden' | 'not-found' | 'conflict' | 'too-large' | 'unknown'
>;

export class GithubError extends Error {
  constructor(
    readonly status: number,
    readonly code: GithubErrorCode,
    detail: string,
  ) {
    super(detail);
    this.name = 'GithubError';
  }
}

function codeForStatus(status: number): GithubErrorCode {
  if (status === 0) return 'network';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not-found';
  if (status === 409) return 'conflict';
  if (status === 411 || status === 413) return 'too-large';
  return 'unknown';
}

function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function decodeBase64(value: string): string {
  const binary = atob(value.replace(/\s/g, ''));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

/**
 * The subset of the GitHub REST API this app needs. Auth and the base URL live
 * in the Rust proxy; this class only builds repo-relative paths.
 */
export class GithubClient {
  private effectiveBranch: string | undefined;

  constructor(
    private readonly transport: GithubTransport,
    private readonly target: SyncTarget,
  ) {}

  private get branch(): string {
    return this.effectiveBranch ?? this.target.branch;
  }

  private async adoptDefaultBranch(): Promise<void> {
    try {
      const repo = await this.getRepo();
      if (repo.defaultBranch) this.effectiveBranch = repo.defaultBranch;
    } catch {
      // Keep the configured branch when repo metadata cannot be read.
    }
  }

  private get repoPath(): string {
    return `/repos/${encodeURIComponent(this.target.owner)}/${encodeURIComponent(this.target.repo)}`;
  }

  private async call(method: 'GET' | 'PUT', path: string, body?: unknown): Promise<unknown> {
    let response;
    try {
      response = await this.transport.send(body === undefined ? { method, path } : { method, path, body });
    } catch (error) {
      throw new GithubError(0, 'network', error instanceof Error ? error.message : String(error));
    }

    if (response.status >= 200 && response.status < 300) return response.body;

    const detail =
      typeof response.body === 'string' ? response.body : JSON.stringify(response.body ?? {});
    throw new GithubError(response.status, codeForStatus(response.status), detail.slice(0, 300));
  }

  async getRepo(): Promise<{ private: boolean; defaultBranch?: string }> {
    const body = (await this.call('GET', this.repoPath)) as {
      private?: unknown;
      default_branch?: unknown;
    };
    return {
      private: body.private === true,
      defaultBranch:
        typeof body.default_branch === 'string' ? body.default_branch : undefined,
    };
  }

  /** Path → blob sha for every file on the branch, in one request. */
  async listTree(): Promise<Map<string, string>> {
    let body;
    try {
      body = (await this.call(
        'GET',
        `${this.repoPath}/git/trees/${encodeURIComponent(this.branch)}?recursive=1`,
      )) as { tree?: unknown; truncated?: unknown };
    } catch (error) {
      // A brand-new repository has no commits yet: GitHub answers 409
      // "Git Repository is empty." Treat it as an empty tree so the first push
      // can create the initial files.
      if (error instanceof GithubError && error.code === 'conflict' && /empty/i.test(error.message)) {
        await this.adoptDefaultBranch();
        return new Map();
      }
      throw error;
    }

    if (!Array.isArray(body.tree)) throw new GithubError(200, 'unknown', 'tree missing');
    if (body.truncated === true) throw new GithubError(200, 'too-large', 'tree truncated');

    const files = new Map<string, string>();
    for (const entry of body.tree as Array<{ path?: unknown; type?: unknown; sha?: unknown }>) {
      if (entry.type === 'blob' && typeof entry.path === 'string' && typeof entry.sha === 'string') {
        files.set(entry.path, entry.sha);
      }
    }
    return files;
  }

  async readBlob(sha: string): Promise<string> {
    const body = (await this.call(
      'GET',
      `${this.repoPath}/git/blobs/${encodeURIComponent(sha)}`,
    )) as { content?: unknown; encoding?: unknown };

    if (typeof body.content !== 'string') {
      throw new GithubError(200, 'too-large', 'blob has no inline content');
    }
    return body.encoding === 'base64' ? decodeBase64(body.content) : body.content;
  }

  /** Current file contents and blob sha, or null when the path is absent. */
  async getFile(path: string): Promise<{ sha: string; content: string } | null> {
    let body;
    try {
      body = (await this.call(
        'GET',
        `${this.repoPath}/contents/${encodePath(path)}?ref=${encodeURIComponent(this.branch)}`,
      )) as { sha?: unknown; content?: unknown; encoding?: unknown };
    } catch (error) {
      if (error instanceof GithubError && error.code === 'not-found') return null;
      throw error;
    }

    if (typeof body.sha !== 'string') throw new GithubError(200, 'unknown', 'file has no sha');
    if (typeof body.content !== 'string') {
      throw new GithubError(200, 'too-large', 'file too large for the contents endpoint');
    }

    return {
      sha: body.sha,
      content: body.encoding === 'base64' ? decodeBase64(body.content) : body.content,
    };
  }

  /** Creates or replaces a file. `sha` must be the version being replaced. */
  async putFile(path: string, content: string, sha?: string): Promise<string | null> {
    const url = `${this.repoPath}/contents/${encodePath(path)}`;
    const message = `boji sync — ${new Date().toISOString()}`;
    try {
      const body = (await this.call('PUT', url, {
        message,
        content: encodeBase64(content),
        branch: this.branch,
        ...(sha ? { sha } : {}),
      })) as { content?: { sha?: unknown } };
      return typeof body.content?.sha === 'string' ? body.content.sha : null;
    } catch (error) {
      // Writing the first file to an empty repository rejects an explicit
      // branch because that branch has no commit yet. Omit the branch once so
      // GitHub creates the initial commit on the repository's default branch.
      if (
        error instanceof GithubError &&
        !sha &&
        (error.code === 'conflict' || error.status === 422) &&
        /empty|branch/i.test(error.message)
      ) {
        await this.adoptDefaultBranch();
        const body = (await this.call('PUT', url, {
          message,
          content: encodeBase64(content),
        })) as { content?: { sha?: unknown } };
        return typeof body.content?.sha === 'string' ? body.content.sha : null;
      }
      throw error;
    }
  }
}
