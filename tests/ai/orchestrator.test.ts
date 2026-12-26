import { describe, expect, it } from 'vitest';
import { runConversation } from '../../src/core/ai/orchestrator';
import type { LlmEvent, LlmProvider, LlmRequest } from '../../src/core/ai/providers/types';
import { readOnlyTools } from '../../src/core/ai/tools';

function scriptedProvider(rounds: LlmEvent[][]) {
  const requests: LlmRequest[] = [];
  const provider: LlmProvider = {
    async *chat(req: LlmRequest): AsyncIterable<LlmEvent> {
      requests.push(req);
      const events = rounds[Math.min(requests.length - 1, rounds.length - 1)] ?? [];
      yield* events;
    },
  };
  return { provider, requests };
}

const baseOptions = {
  tools: readOnlyTools,
  signal: new AbortController().signal,
  executeTool: async () => '{"ok":true}',
};

describe('runConversation', () => {
  it('forwards text when the model does not call tools', async () => {
    const { provider, requests } = scriptedProvider([
      [
        { type: 'text', delta: '第一段' },
        { type: 'text', delta: '，第二段' },
        { type: 'usage', input: 100, output: 20 },
      ],
    ]);
    const events: LlmEvent[] = [];

    await runConversation({
      ...baseOptions,
      provider,
      messages: [{ role: 'user', content: '你好' }],
      onEvent: (event) => events.push(event),
    });

    expect(requests).toHaveLength(1);
    expect(events).toEqual([
      { type: 'text', delta: '第一段' },
      { type: 'text', delta: '，第二段' },
      { type: 'usage', input: 100, output: 20 },
    ]);
  });

  it('executes tool calls and sends results back before the final answer', async () => {
    const { provider, requests } = scriptedProvider([
      [
        {
          type: 'tool_call',
          call: { id: 'c1', name: 'get_athlete_profile', arguments: {} },
        },
      ],
      [{ type: 'text', delta: '完成' }],
    ]);
    const executed: string[] = [];
    const started: string[] = [];

    await runConversation({
      ...baseOptions,
      provider,
      messages: [{ role: 'user', content: '我练得怎么样' }],
      executeTool: async (call) => {
        executed.push(call.name);
        return '{"answer":42}';
      },
      onToolCall: (call) => started.push(call.name),
      onEvent: () => {},
    });

    expect(executed).toEqual(['get_athlete_profile']);
    expect(started).toEqual(['get_athlete_profile']);
    expect(requests).toHaveLength(2);

    const secondRound = requests[1].messages;
    expect(secondRound.at(-1)).toMatchObject({
      role: 'tool',
      toolCallId: 'c1',
      toolName: 'get_athlete_profile',
    });
    expect(secondRound.at(-1)?.content).toContain('{"answer":42}');
  });

  it('stops after the configured number of tool rounds', async () => {
    const call: LlmEvent = {
      type: 'tool_call',
      call: { id: 'c', name: 'get_athlete_profile', arguments: {} },
    };
    const { provider, requests } = scriptedProvider([[call], [call], [call], [call]]);

    await runConversation({
      ...baseOptions,
      provider,
      messages: [{ role: 'user', content: 'hi' }],
      onEvent: () => {},
    });

    expect(requests).toHaveLength(3);
    expect(requests[2].tools).toEqual([]);
  });

  it('stops immediately on an error event', async () => {
    const { provider, requests } = scriptedProvider([
      [
        { type: 'error', code: 'unauthorized', message: 'bad key' },
        { type: 'tool_call', call: { id: 'c', name: 'get_athlete_profile', arguments: {} } },
      ],
      [{ type: 'text', delta: 'should not run' }],
    ]);

    await runConversation({
      ...baseOptions,
      provider,
      messages: [{ role: 'user', content: 'hi' }],
      onEvent: () => {},
    });

    expect(requests).toHaveLength(1);
  });
});
