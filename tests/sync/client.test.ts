import { describe, expect, it } from 'vitest';
import { GithubClient } from '../../src/core/sync/client';
import { FakeGithub } from './fakeGithub';

const target = { owner: 'o', repo: 'r', branch: 'main', prefix: '' };

describe('GithubClient', () => {
  it('lists the tree, reads blobs and round-trips a file', async () => {
    const fake = new FakeGithub();
    fake.seed('profile.json', '{"nickname":"一政"}');
    const client = new GithubClient(fake, target);

    const tree = await client.listTree();
    const sha = tree.get('profile.json');
    expect(sha).toBeTruthy();
    expect(await client.readBlob(sha ?? '')).toBe('{"nickname":"一政"}');

    const file = await client.getFile('profile.json');
    expect(file?.content).toBe('{"nickname":"一政"}');
    expect(await client.getFile('missing.json')).toBeNull();

    await client.putFile('profile.json', '{"nickname":"政"}', file?.sha);
    expect((await client.getFile('profile.json'))?.content).toBe('{"nickname":"政"}');
  });

  it('rejects a stale sha with a conflict', async () => {
    const fake = new FakeGithub();
    fake.seed('profile.json', '{}');
    const client = new GithubClient(fake, target);
    await expect(client.putFile('profile.json', '{}', 'stale')).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('maps auth failures', async () => {
    const client = new GithubClient(
      { send: async () => ({ status: 401, body: { message: 'bad token' } }) },
      target,
    );
    await expect(client.getRepo()).rejects.toMatchObject({
      code: 'unauthorized',
      status: 401,
    });
  });

  it('maps transport failures to network errors', async () => {
    const client = new GithubClient(
      {
        send: async () => {
          throw new Error('offline');
        },
      },
      target,
    );
    await expect(client.getRepo()).rejects.toMatchObject({ code: 'network', status: 0 });
  });

  it('handles a brand-new empty repository on the first push', async () => {
    const files = new Map<string, string>();
    const sent: Array<{ method: string; path: string; body?: unknown }> = [];
    const transport = {
      async send(request: { method: 'GET' | 'PUT'; path: string; body?: unknown }) {
        sent.push(request);
        if (request.method === 'GET' && request.path === '/repos/o/r') {
          return { status: 200, body: { private: true, default_branch: 'main' } };
        }
        if (request.method === 'GET' && request.path.includes('/git/trees/')) {
          return { status: 409, body: { message: 'Git Repository is empty.' } };
        }
        if (request.method === 'PUT' && request.path.includes('/contents/')) {
          const payload = request.body as { branch?: string; content: string; sha?: string };
          if (files.size === 0 && payload.branch) {
            return { status: 422, body: { message: "Branch 'main' does not exist." } };
          }
          files.set(request.path, payload.content);
          return { status: 201, body: { content: { sha: `sha-${files.size}` } } };
        }
        return { status: 404, body: { message: 'Not Found' } };
      },
    };
    const client = new GithubClient(transport, target);

    expect((await client.listTree()).size).toBe(0);
    const sha = await client.putFile('profile.json', '{"nickname":"一政"}');
    expect(sha).toBeTruthy();
    expect(sent.some((request) => request.method === 'PUT' && request.body && !('branch' in (request.body as object)))).toBe(
      true,
    );
    expect(files.size).toBe(1);
  });
});
