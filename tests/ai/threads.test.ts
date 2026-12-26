import { describe, expect, it } from 'vitest';
import { removeTurn, type StoredChatMessage } from '../../src/core/ai/threads';

function msg(id: string, role: StoredChatMessage['role']): StoredChatMessage {
  return { id, role, content: id, createdAt: '2026-12-16T00:00:00.000Z' };
}

describe('removeTurn', () => {
  it('removes a user message together with its assistant reply', () => {
    const messages = [msg('u1', 'user'), msg('a1', 'assistant'), msg('u2', 'user'), msg('a2', 'assistant')];
    expect(removeTurn(messages, 'u1').map((m) => m.id)).toEqual(['u2', 'a2']);
    expect(removeTurn(messages, 'u2').map((m) => m.id)).toEqual(['u1', 'a1']);
  });

  it('removes only the user message when no reply follows', () => {
    const messages = [msg('u1', 'user'), msg('a1', 'assistant'), msg('u2', 'user')];
    expect(removeTurn(messages, 'u2').map((m) => m.id)).toEqual(['u1', 'a1']);
  });

  it('does not remove a following user message', () => {
    const messages = [msg('u1', 'user'), msg('u2', 'user'), msg('a2', 'assistant')];
    expect(removeTurn(messages, 'u1').map((m) => m.id)).toEqual(['u2', 'a2']);
  });

  it('returns the same array for an unknown id', () => {
    const messages = [msg('u1', 'user')];
    expect(removeTurn(messages, 'missing')).toBe(messages);
  });
});
