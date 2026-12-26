import type { ChatMessage, LlmEvent, LlmProvider, LlmRequest } from './types';
import { errorCode, readErrorBody, sseData, stripSlash } from './sse';

export interface GeminiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
}

type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } }
  | { functionCall: { name: string; args: Record<string, unknown> } }
  | { functionResponse: { name: string; response: Record<string, unknown> } };

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export function toGeminiContents(messages: ChatMessage[]): {
  systemInstruction?: { parts: { text: string }[] };
  contents: GeminiContent[];
} {
  const system: string[] = [];
  const contents: GeminiContent[] = [];

  for (const message of messages) {
    if (message.role === 'system') {
      system.push(message.content);
      continue;
    }
    if (message.role === 'tool') {
      contents.push({
        role: 'user',
        parts: [
          {
            functionResponse: {
              name: message.toolName ?? 'tool',
              response: { result: message.content },
            },
          },
        ],
      });
      continue;
    }
    if (message.role === 'assistant') {
      const parts: GeminiPart[] = [];
      if (message.content) parts.push({ text: message.content });
      for (const call of message.toolCalls ?? []) {
        parts.push({ functionCall: { name: call.name, args: call.arguments } });
      }
      contents.push({ role: 'model', parts });
      continue;
    }
    const parts: GeminiPart[] = [];
    if (message.content) parts.push({ text: message.content });
    for (const image of message.images ?? []) {
      parts.push({ inlineData: { mimeType: image.mediaType, data: image.data } });
    }
    contents.push({ role: 'user', parts });
  }

  return {
    ...(system.length ? { systemInstruction: { parts: [{ text: system.join('\n\n') }] } } : {}),
    contents,
  };
}

/** Gemini generateContent 适配器。 */
export function createGeminiProvider(config: GeminiConfig): LlmProvider {
  return {
    async *chat(req: LlmRequest): AsyncIterable<LlmEvent> {
      const { systemInstruction, contents } = toGeminiContents(req.messages);
      const base = stripSlash(config.baseUrl);
      const model = encodeURIComponent(config.model);
      const key = encodeURIComponent(config.apiKey);
      const url = req.stream
        ? `${base}/models/${model}:streamGenerateContent?alt=sse&key=${key}`
        : `${base}/models/${model}:generateContent?key=${key}`;

      const body = {
        ...(systemInstruction ? { systemInstruction } : {}),
        contents,
        generationConfig: {
          temperature: config.temperature ?? 0.4,
          maxOutputTokens: config.maxTokens ?? 1200,
        },
        ...(req.tools.length
          ? {
              tools: [
                {
                  functionDeclarations: req.tools.map((tool) => ({
                    name: tool.name,
                    description: tool.description,
                    parameters: tool.parameters,
                  })),
                },
              ],
            }
          : {}),
      };

      let response: Response;
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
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

      type GeminiChunk = {
        candidates?: {
          content?: { parts?: ({ text?: string; functionCall?: { name?: string; args?: Record<string, unknown> } })[] };
        }[];
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };

      const seenCalls = new Set<string>();

      const handleChunk = function* (chunk: GeminiChunk): Generator<LlmEvent> {
        for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
          if (part.text) yield { type: 'text', delta: part.text };
          if (part.functionCall?.name) {
            const signature = `${part.functionCall.name}:${JSON.stringify(part.functionCall.args ?? {})}`;
            if (seenCalls.has(signature)) continue;
            seenCalls.add(signature);
            yield {
              type: 'tool_call',
              call: {
                id: `gemini-${seenCalls.size}`,
                name: part.functionCall.name,
                arguments: part.functionCall.args ?? {},
              },
            };
          }
        }
        if (chunk.usageMetadata) {
          yield {
            type: 'usage',
            input: chunk.usageMetadata.promptTokenCount ?? 0,
            output: chunk.usageMetadata.candidatesTokenCount ?? 0,
          };
        }
      };

      if (!req.stream) {
        yield* handleChunk((await response.json()) as GeminiChunk);
        return;
      }

      for await (const data of sseData(response)) {
        if (!data) continue;
        let chunk: GeminiChunk;
        try {
          chunk = JSON.parse(data);
        } catch {
          continue;
        }
        yield* handleChunk(chunk);
      }
    },
  };
}
