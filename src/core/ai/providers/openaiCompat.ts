import type { ChatMessage, LlmEvent, LlmProvider, LlmRequest, ToolCall } from './types';
import { imageDataUrl } from './types';
import { errorCode, readErrorBody, sseData, stripSlash } from './sse';

export interface OpenAiCompatConfig {
  baseUrl: string;
  apiKey?: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
}

type OpenAiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null | OpenAiContentPart[];
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
}

export function toOpenAiMessages(messages: ChatMessage[]): OpenAiMessage[] {
  return messages.map((message) => {
    if (message.role === 'assistant' && message.toolCalls?.length) {
      return {
        role: 'assistant',
        content: message.content || null,
        tool_calls: message.toolCalls.map((call) => ({
          id: call.id,
          type: 'function' as const,
          function: { name: call.name, arguments: JSON.stringify(call.arguments) },
        })),
      };
    }
    if (message.role === 'tool') {
      return { role: 'tool', content: message.content, tool_call_id: message.toolCallId };
    }
    if (message.role === 'user' && message.images?.length) {
      const parts: OpenAiContentPart[] = [];
      if (message.content) parts.push({ type: 'text', text: message.content });
      for (const image of message.images) {
        parts.push({ type: 'image_url', image_url: { url: imageDataUrl(image) } });
      }
      return { role: 'user', content: parts };
    }
    return { role: message.role, content: message.content };
  });
}

/** OpenAI 兼容适配器（OpenAI / DeepSeek / 通义 / Kimi / Ollama / 自定义）。 */
export function createOpenAiCompatProvider(config: OpenAiCompatConfig): LlmProvider {
  return {
    async *chat(req: LlmRequest): AsyncIterable<LlmEvent> {
      const tools = req.tools.length
        ? req.tools.map((tool) => ({
            type: 'function' as const,
            function: { name: tool.name, description: tool.description, parameters: tool.parameters },
          }))
        : undefined;

      let response: Response;
      try {
        response = await fetch(`${stripSlash(config.baseUrl)}/chat/completions`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
          },
          body: JSON.stringify({
            model: config.model,
            messages: toOpenAiMessages(req.messages),
            temperature: config.temperature ?? 0.4,
            max_tokens: config.maxTokens ?? 1200,
            stream: req.stream,
            ...(req.stream ? { stream_options: { include_usage: true } } : {}),
            ...(tools ? { tools } : {}),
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
          choices?: { message?: { content?: string; tool_calls?: OpenAiMessage['tool_calls'] } }[];
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        const message = body.choices?.[0]?.message;
        if (message?.content) yield { type: 'text', delta: message.content };
        if (body.usage) {
          yield { type: 'usage', input: body.usage.prompt_tokens ?? 0, output: body.usage.completion_tokens ?? 0 };
        }
        yield* toolEvents(message?.tool_calls);
        return;
      }

      const pending = new Map<number, { id: string; name: string; args: string }>();

      for await (const data of sseData(response)) {
        if (data === '[DONE]') break;
        if (!data) continue;

        let chunk: {
          choices?: {
            delta?: {
              content?: string;
              tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[];
            };
          }[];
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        try {
          chunk = JSON.parse(data);
        } catch {
          continue;
        }

        const delta = chunk.choices?.[0]?.delta;
        if (delta?.content) yield { type: 'text', delta: delta.content };

        for (const call of delta?.tool_calls ?? []) {
          const slot = pending.get(call.index) ?? { id: '', name: '', args: '' };
          if (call.id) slot.id = call.id;
          if (call.function?.name) slot.name = call.function.name;
          if (call.function?.arguments) slot.args += call.function.arguments;
          pending.set(call.index, slot);
        }

        if (chunk.usage) {
          yield { type: 'usage', input: chunk.usage.prompt_tokens ?? 0, output: chunk.usage.completion_tokens ?? 0 };
        }
      }

      for (const [index, slot] of [...pending.entries()].sort((a, b) => a[0] - b[0])) {
        if (!slot.name) continue;
        yield {
          type: 'tool_call',
          call: { id: slot.id || `${slot.name}-${index}`, name: slot.name, arguments: parseArgs(slot.args) },
        };
      }
    },
  };
}

function* toolEvents(
  calls: { id: string; function: { name: string; arguments: string } }[] | undefined,
): Generator<LlmEvent> {
  for (const call of calls ?? []) {
    yield {
      type: 'tool_call',
      call: { id: call.id, name: call.function.name, arguments: parseArgs(call.function.arguments) } satisfies ToolCall,
    };
  }
}

export function parseArgs(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
