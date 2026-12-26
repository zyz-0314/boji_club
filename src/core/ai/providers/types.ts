export interface ChatImage {
  id: string;
  mediaType: string;
  /** base64，不含 data: 前缀 */
  data: string;
  name?: string;
}

export function imageDataUrl(image: ChatImage): string {
  return `data:${image.mediaType};base64,${image.data}`;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  images?: ChatImage[];
  toolCalls?: ToolCall[];
  toolCallId?: string;
  toolName?: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export type LlmEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; call: ToolCall }
  | { type: 'usage'; input: number; output: number }
  | { type: 'error'; message: string; code?: string };

export interface LlmRequest {
  messages: ChatMessage[];
  tools: ToolDefinition[];
  stream: boolean;
  signal: AbortSignal;
}

export interface LlmProvider {
  chat(req: LlmRequest): AsyncIterable<LlmEvent>;
}

export type ProviderId =
  | 'openai'
  | 'deepseek'
  | 'qwen'
  | 'kimi'
  | 'anthropic'
  | 'gemini'
  | 'ollama'
  | 'custom';

export type ProviderFamily = 'openai' | 'anthropic' | 'gemini';

export function providerFamily(provider: string): ProviderFamily {
  if (provider === 'anthropic') return 'anthropic';
  if (provider === 'gemini') return 'gemini';
  return 'openai';
}
