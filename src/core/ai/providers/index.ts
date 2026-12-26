import type { CoachSettings } from '@/core/models/profile';
import type { LlmProvider } from './types';
import { providerFamily } from './types';
import { createOpenAiCompatProvider } from './openaiCompat';
import { createAnthropicProvider } from './anthropic';
import { createGeminiProvider } from './gemini';
import { maxTokensForReplyLength } from '../prompts/coach.v1';

export function createProvider(settings: CoachSettings): LlmProvider {
  const baseUrl = settings.baseUrl?.trim() ?? '';
  const apiKey = settings.apiKey?.trim() ?? '';
  const model = settings.model?.trim() ?? '';
  const temperature = settings.temperature ?? 0.4;
  const maxTokens = maxTokensForReplyLength(settings.replyLength);

  switch (providerFamily(settings.provider)) {
    case 'anthropic':
      return createAnthropicProvider({
        baseUrl: baseUrl || 'https://api.anthropic.com',
        apiKey,
        model,
        temperature,
        maxTokens,
      });
    case 'gemini':
      return createGeminiProvider({
        baseUrl: baseUrl || 'https://generativelanguage.googleapis.com/v1beta',
        apiKey,
        model,
        temperature,
        maxTokens,
      });
    default:
      return createOpenAiCompatProvider({ baseUrl, apiKey, model, temperature, maxTokens });
  }
}
