import type { ChatMessage, LlmEvent, LlmProvider, ToolCall, ToolDefinition } from './providers/types';
import { AI_BUDGETS } from './budgets';

export interface OrchestratorOptions {
  provider: LlmProvider;
  messages: ChatMessage[];
  tools: ToolDefinition[];
  signal: AbortSignal;
  onEvent: (event: LlmEvent) => void;
  onToolCall?: (call: ToolCall) => void;
  executeTool: (call: ToolCall) => Promise<string>;
  maxToolRounds?: number;
  maxCallsPerRound?: number;
}

/**
 * 请求模型 → 若有 tool_call 则本地执行并回传 → 直到模型给出最终文本。
 * 单轮最多 maxCallsPerRound 个工具调用，整体最多 maxToolRounds 轮。
 */
export async function runConversation(options: OrchestratorOptions): Promise<void> {
  const messages: ChatMessage[] = [...options.messages];
  const maxRounds = options.maxToolRounds ?? AI_BUDGETS.maxToolRounds;
  const maxCalls = options.maxCallsPerRound ?? AI_BUDGETS.maxCallsPerRound;

  for (let round = 0; round <= maxRounds; round += 1) {
    const allowTools = round < maxRounds;
    const calls: ToolCall[] = [];
    let text = '';

    for await (const event of options.provider.chat({
      messages,
      tools: allowTools ? options.tools : [],
      stream: true,
      signal: options.signal,
    })) {
      if (event.type === 'tool_call') {
        if (allowTools) calls.push(event.call);
        continue;
      }
      if (event.type === 'text') text += event.delta;
      options.onEvent(event);
      if (event.type === 'error') return;
    }

    if (!calls.length) return;

    const selected = calls.slice(0, maxCalls);
    messages.push({ role: 'assistant', content: text, toolCalls: selected });

    for (const call of selected) {
      options.onToolCall?.(call);
      const content = await options.executeTool(call);
      messages.push({
        role: 'tool',
        content: `<tool_result name="${call.name}">\n${content}\n</tool_result>`,
        toolCallId: call.id,
        toolName: call.name,
      });
    }
  }
}
