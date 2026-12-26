import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_THREADS,
  loadActiveThreadId,
  loadThreads,
  newThread,
  removeThread,
  saveActiveThreadId,
  saveThreads,
  threadDisplayTitle,
  threadTitle,
  type StoredChatMessage,
  type StoredThread,
} from '../../src/core/ai/threads';
import type { ChatImage } from '../../src/core/ai/providers/types';

class MemoryStorage {
  protected map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

class QuotaStorage extends MemoryStorage {
  constructor(private readonly limit: number) {
    super();
  }
  override setItem(key: string, value: string) {
    if (value.length > this.limit) throw new Error('QuotaExceededError');
    super.setItem(key, value);
  }
}

function message(id: string, content: string, extra: Partial<StoredChatMessage> = {}): StoredChatMessage {
  return {
    id,
    role: 'user',
    content,
    createdAt: '2026-12-16T00:00:00.000Z',
    ...extra,
  };
}

function thread(id: string, updatedAt: string, messages: StoredChatMessage[] = []): StoredThread {
  return { id, createdAt: updatedAt, updatedAt, messages };
}

let storage: MemoryStorage;
beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('multi-thread store', () => {
  it('migrates the legacy single thread into a thread list', () => {
    const legacy = [
      message('u1', '旧消息'),
      { ...message('a1', '旧回复'), role: 'assistant' as const },
    ];
    storage.setItem('boji.chat.v1', JSON.stringify(legacy));
    const threads = loadThreads();
    expect(threads).toHaveLength(1);
    expect(threads[0].messages.map((item) => item.content)).toEqual(['旧消息', '旧回复']);
    expect(storage.getItem('boji.chat.v1')).toBeNull();
    expect(JSON.parse(storage.getItem('boji.chat.threads.v1')!)).toHaveLength(1);
  });

  it('returns an empty list when nothing is stored', () => {
    expect(loadThreads()).toEqual([]);
    expect(loadActiveThreadId()).toBeNull();
  });

  it('saves and reloads multiple threads and the active id', () => {
    const a = thread('t1', '2026-12-10T10:00:00.000Z', [message('u1', '对话一')]);
    const b = thread('t2', '2026-12-11T10:00:00.000Z', [message('u2', '对话二')]);
    saveThreads([a, b]);
    saveActiveThreadId('t1');
    expect(loadThreads().map((item) => item.id)).toEqual(['t2', 't1']);
    expect(loadActiveThreadId()).toBe('t1');
  });

  it('caps stored threads to the newest MAX_THREADS', () => {
    const threads = Array.from({ length: MAX_THREADS + 5 }, (_, index) =>
      thread(
        `t${index}`,
        new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
        [message(`u${index}`, `消息 ${index}`)],
      ),
    );
    saveThreads(threads);
    const loaded = loadThreads();
    expect(loaded).toHaveLength(MAX_THREADS);
    expect(loaded[0].id).toBe(`t${MAX_THREADS + 4}`);
    expect(loaded.some((item) => item.id === 't0')).toBe(false);
  });

  it('drops images from the oldest threads when storage quota is hit', () => {
    const big: ChatImage = { id: 'img', mediaType: 'image/jpeg', data: 'x'.repeat(400) };
    storage = new QuotaStorage(1000);
    vi.stubGlobal('localStorage', storage);
    const older = thread('old', '2026-12-10T10:00:00.000Z', [
      message('u1', '旧对话', { images: [big] }),
    ]);
    const newer = thread('new', '2026-12-11T10:00:00.000Z', [
      message('u2', '新对话', { images: [{ ...big, id: 'img2' }] }),
    ]);
    saveThreads([older, newer]);
    const loaded = loadThreads();
    expect(loaded).toHaveLength(2);
    const savedNewer = loaded.find((item) => item.id === 'new')!;
    const savedOlder = loaded.find((item) => item.id === 'old')!;
    expect(savedNewer.messages[0].images).toHaveLength(1);
    expect(savedOlder.messages[0].images).toBeUndefined();
    expect(savedOlder.messages[0].content).toBe('旧对话');
  });
});

describe('removeThread', () => {
  const a = thread('a', '2026-12-10T10:00:00.000Z', [message('u1', 'A')]);
  const b = thread('b', '2026-12-12T10:00:00.000Z', [message('u2', 'B')]);
  const c = thread('c', '2026-12-11T10:00:00.000Z', [message('u3', 'C')]);

  it('keeps the active thread when deleting another one', () => {
    const result = removeThread([a, b, c], 'a', 'c');
    expect(result.threads.map((item) => item.id)).toEqual(['a', 'b']);
    expect(result.activeId).toBe('a');
  });

  it('switches to the most recently updated remaining thread when deleting the active one', () => {
    const result = removeThread([a, b, c], 'a', 'a');
    expect(result.threads.map((item) => item.id)).toEqual(['b', 'c']);
    expect(result.activeId).toBe('b');
  });

  it('creates a fresh empty thread when the last thread is deleted', () => {
    const result = removeThread([a], 'a', 'a');
    expect(result.threads).toHaveLength(1);
    expect(result.threads[0].messages).toEqual([]);
    expect(result.activeId).toBe(result.threads[0].id);
  });

  it('returns unchanged state for an unknown thread id', () => {
    const result = removeThread([a, b], 'a', 'missing');
    expect(result.threads.map((item) => item.id)).toEqual(['a', 'b']);
    expect(result.activeId).toBe('a');
  });
});

describe('threadTitle', () => {
  it('uses the first user message, collapsed to one line and truncated', () => {
    expect(threadTitle([message('u', '第一行\n第二行')], '新对话')).toBe('第一行 第二行');
    expect(threadTitle([message('u', 'x'.repeat(40))], '新对话')).toBe(`${'x'.repeat(28)}…`);
    expect(threadTitle([], '新对话')).toBe('新对话');
  });

  it('falls back for image-only first messages', () => {
    const image: ChatImage = { id: 'img', mediaType: 'image/jpeg', data: 'x' };
    expect(threadTitle([message('u', '', { images: [image] })], '新对话', '图片对话')).toBe(
      '图片对话',
    );
  });
});

describe('threadDisplayTitle', () => {
  it('prefers the custom title and falls back to the auto title', () => {
    const withTitle: StoredThread = {
      ...thread('t', '2026-12-16T00:00:00.000Z', [message('u', '自动标题')]),
      title: '  半马训练计划  ',
    };
    expect(threadDisplayTitle(withTitle, '新对话')).toBe('半马训练计划');
    const auto = thread('t2', '2026-12-16T00:00:00.000Z', [message('u', '自动标题')]);
    expect(threadDisplayTitle(auto, '新对话')).toBe('自动标题');
    expect(threadDisplayTitle({ ...auto, title: '   ' }, '新对话')).toBe('自动标题');
  });

  it('round-trips a custom title through save and load', () => {
    const custom: StoredThread = {
      ...thread('t', '2026-12-16T00:00:00.000Z', [message('u', '自动标题')]),
      title: '自定义名称',
    };
    saveThreads([custom]);
    expect(loadThreads()[0].title).toBe('自定义名称');
  });
});

describe('newThread', () => {
  it('creates an empty thread with matching timestamps', () => {
    const created = newThread(new Date('2026-12-16T08:00:00.000Z'));
    expect(created.messages).toEqual([]);
    expect(created.createdAt).toBe('2026-12-16T08:00:00.000Z');
    expect(created.updatedAt).toBe(created.createdAt);
    expect(created.id).toBeTruthy();
  });
});
