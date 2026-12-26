import type {
  GithubRequest,
  GithubResponse,
  GithubTransport,
} from '../../src/core/sync/types';

function hash(text: string): string {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0).toString(16);
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): string {
  const binary = atob(value.replace(/\s/g, ''));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function ok(body: unknown): GithubResponse {
  return { status: 200, body };
}

function failure(status: number): GithubResponse {
  return { status, body: { message: `HTTP ${status}` } };
}

/** In-memory stand-in for the Rust GitHub proxy. Fixed repo `o/r`. */
export class FakeGithub implements GithubTransport {
  readonly files = new Map<string, string>();
  readonly requests: GithubRequest[] = [];
  readonly conflictOnce = new Set<string>();
  repoPrivate = true;

  seed(path: string, content: string): void {
    this.files.set(path, content);
  }

  content(path: string): string | null {
    return this.files.get(path) ?? null;
  }

  countBlobRequests(): number {
    return this.requests.filter((request) => request.path.includes('/git/blobs/')).length;
  }

  private sha(path: string): string {
    return hash(`${path}:${this.files.get(path) ?? ''}`);
  }

  async send(request: GithubRequest): Promise<GithubResponse> {
    this.requests.push(request);
    const { method, path } = request;

    if (path === '/repos/o/r') {
      return ok({ private: this.repoPrivate, default_branch: 'main' });
    }

    if (path.startsWith('/repos/o/r/git/trees/')) {
      return ok({
        truncated: false,
        tree: [...this.files.keys()].map((filePath) => ({
          path: filePath,
          type: 'blob',
          sha: this.sha(filePath),
        })),
      });
    }

    if (path.startsWith('/repos/o/r/git/blobs/')) {
      const sha = decodeURIComponent(path.split('/').pop() ?? '');
      const filePath = [...this.files.keys()].find((candidate) => this.sha(candidate) === sha);
      if (!filePath) return failure(404);
      return ok({ content: toBase64(this.files.get(filePath) ?? ''), encoding: 'base64' });
    }

    if (path.startsWith('/repos/o/r/contents/')) {
      const raw = path.slice('/repos/o/r/contents/'.length).split('?')[0] ?? '';
      const filePath = raw.split('/').map(decodeURIComponent).join('/');

      if (method === 'GET') {
        if (!this.files.has(filePath)) return failure(404);
        return ok({
          sha: this.sha(filePath),
          content: toBase64(this.files.get(filePath) ?? ''),
          encoding: 'base64',
        });
      }

      if (method === 'PUT') {
        const body = request.body as { content: string; sha?: string };
        if (this.conflictOnce.delete(filePath)) return failure(409);
        if (this.files.has(filePath) && body.sha !== this.sha(filePath)) return failure(409);
        this.files.set(filePath, fromBase64(body.content));
        return ok({ content: { sha: this.sha(filePath) } });
      }
    }

    return failure(404);
  }
}
