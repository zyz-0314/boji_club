import type { ChatMessage, LlmEvent, LlmProvider, LlmRequest, ToolCall } from './types';
import { errorCode, readErrorBody, sseData, stripSlash } from './sse';
import { parseArgs } from './openaiCompat';

export interface AnthropicConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
}

type AnthropicBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string };

interface AnthropicMessage {
  role: 'user' | 'assistant';
  content: AnthropicBlock[];
}

export function toAnthropicMessages(messages: ChatMessage[]): {
  system: string;
  messages: AnthropicMessage[];
} {
  const system: string[] = [];
  const converted: AnthropicMessage[] = [];

  for (const message of messages) {
    if (message.role === 'system') {
      system.push(message.content);
      continue;
    }
    if (message.role === 'tool') {
      converted.push({
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: message.toolCallId ?? '', content: message.content },
        ],
      });
      continue;
    }
    if (message.role === 'assistant') {
      const blocks: AnthropicBlock[] = [];
      if (message.content) blocks.push({ type: 'text', text: message.content });
      for (const call of message.toolCalls ?? []) {
        blocks.push({ type: 'tool_use', id: call.id, name: call.name, input: call.arguments });
      }
      converted.push({ role: 'assistant', content: blocks });
      continue;
    }
    const blocks: AnthropicBlock[] = [];
    for (const image of message.images ?? []) {
      blocks.push({
        type: 'image',
        source: { type: 'base64', media_type: image.mediaType, data: image.data },
      });
    }
    if (message.content) blocks.push({ type: 'text', text: message.content });
    converted.push({
      role: 'user',
      content: blocks.length ? blocks : [{ type: 'text', text: message.content }],
    });
  }

  return { system: system.join('\n\n'), messages: converted };
}

/** Anthropic Messages API 适配器（浏览器直连需 dangerous-direct-browser-access 头）。 */
export function createAnthropicProvider(config: AnthropicConfig): LlmProvider {
  return {
    async *chat(req: LlmRequest): AsyncIterable<LlmEvent> {
      const { system, messages } = toAnthropicMessages(req.messages);

      let response: Response;
      try {
        response = await fetch(`${stripSlash(config.baseUrl)}/v1/messages`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': config.apiKey,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify({
            model: config.model,
            max_tokens: config.maxTokens ?? 1200,
            temperature: config.temperature ?? 0.4,
            ...(system ? { system } : {}),
            messages,
            ...(req.tools.length
              ? {
                  tools: req.tools.map((tool) => ({
                    name: tool.name,
                    description: tool.description,
                    input_schema: tool.parameters,
                  })),
                }
              : {}),
            stream: req.stream,
          }),
          signal: req.signal,
        });
      } catch (error) {
        if (req.signal.aborted) throw error;
        yield { type: 'error', code: 'network', message: error instanceof Error ? error.message : 'network error' };
        return;
      }

      if (!response.ok) {
        yield { type: 'error', code: errorCode(response.status), message: await readErrorBody(response) };
        return;
      }

      if (!req.stream) {
        const body = (await response.json()) as {
          content?: { type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> }[];
          usage?: { input_tokens?: number; output_tokens?: number };
        };
        for (const block of body.content ?? []) {
          if (block.type === 'text' && block.text) yield { type: 'text', delta: block.text };
          if (block.type === 'tool_use' && block.id && block.name) {
            yield { type: 'tool_call', call: { id: block.id, name: block.name, arguments: block.input ?? {} } };
          }
        }
        if (body.usage) {
          yield { type: 'usage', input: body.usage.input_tokens ?? 0, output: body.usage.output_tokens ?? 0 };
        }
        return;
      }

      const toolBlocks = new Map<number, { id: string; name: string; json: string }>();
      let inputTokens = 0;

      for await (const data of sseData(response)) {
        if (!data) continue;
        let event: {
          type?: string;
          index?: number;
          message?: { usage?: { input_tokens?: number } };
          content_block?: { type?: string; id?: string; name?: string };
          delta?: { type?: string; text?: string; partial_json?: string; stop_reason?: string };
          usage?: { input_tokens?: number; output_tokens?: number };
          error?: { message?: string };
        };
        try {
          event = JSON.parse(data);
        } catch {
          continue;
        }

        switch (event.type) {
          case 'message_start':
            inputTokens = event.message?.usage?.input_tokens ?? inputTokens;
            break;
          case 'content_block_start':
            if (event.content_block?.type === 'tool_use' && event.index != null) {
              toolBlocks.set(event.index, {
                id: event.content_block.id ?? '',
                name: event.content_block.name ?? '',
                json: '',
              });
            }
            break;
          case 'content_block_delta':
            if (event.delta?.type === 'text_delta' && event.delta.text) {
              yield { type: 'text', delta: event.delta.text };
            }
            if (event.delta?.type === 'input_json_delta' && event.delta.partial_json && event.index != null) {
              const block = toolBlocks.get(event.index);
              if (block) block.json += event.delta.partial_json;
            }
            break;
          case 'message_delta':
            if (event.usage) {
              yield {
                type: 'usage',
                input: event.usage.input_tokens ?? inputTokens,
                output: event.usage.output_tokens ?? 0,
              };
            }
            break;
          case 'error':
            yield { type: 'error', code: 'http', message: event.error?.message ?? 'stream error' };
            return;
          default:
            break;
        }
      }

      for (const [index, block] of [...toolBlocks.entries()].sort((a, b) => a[0] - b[0])) {
        const call: ToolCall = {
          id: block.id || `${block.name}-${index}`,
          name: block.name,
          arguments: parseArgs(block.json),
        };
        yield { type: 'tool_call', call };
      }
    },
  };
}
