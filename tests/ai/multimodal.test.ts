import { describe, expect, it } from 'vitest';
import { toOpenAiMessages } from '../../src/core/ai/providers/openaiCompat';
import { toAnthropicMessages } from '../../src/core/ai/providers/anthropic';
import { toGeminiContents } from '../../src/core/ai/providers/gemini';
import { fitImageSize, isSupportedImageType } from '../../src/core/ai/images';
import { buildContextMessages, isSmallTalk } from '../../src/core/ai/context';
import { AI_BUDGETS } from '../../src/core/ai/budgets';
import type { ChatImage, ChatMessage } from '../../src/core/ai/providers/types';

const image: ChatImage = { id: 'img-1', mediaType: 'image/jpeg', data: 'QUJD', name: 'shot.jpg' };
const userWithImage: ChatMessage = { role: 'user', content: '看看这张图', images: [image] };

describe('multimodal provider conversion', () => {
  it('openai-compatible sends image_url parts', () => {
    const messages = toOpenAiMessages([userWithImage]);
    expect(messages[0].content).toEqual([
      { type: 'text', text: '看看这张图' },
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,QUJD' } },
    ]);
  });

  it('keeps plain text messages as strings', () => {
    expect(toOpenAiMessages([{ role: 'user', content: '你好' }])[0].content).toBe('你好');
  });

  it('anthropic sends base64 image blocks', () => {
    const { messages } = toAnthropicMessages([{ role: 'system', content: 'sys' }, userWithImage]);
    expect(messages[0].content).toEqual([
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } },
      { type: 'text', text: '看看这张图' },
    ]);
  });

  it('gemini sends inlineData parts', () => {
    const { contents } = toGeminiContents([userWithImage]);
    expect(contents[0].parts).toEqual([
      { text: '看看这张图' },
      { inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } },
    ]);
  });

  it('supports image-only user messages', () => {
    const onlyImage: ChatMessage = { role: 'user', content: '', images: [image] };
    expect(toGeminiContents([onlyImage]).contents[0].parts).toEqual([
      { inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } },
    ]);
    expect(toOpenAiMessages([onlyImage])[0].content).toEqual([
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,QUJD' } },
    ]);
  });
});

describe('image preparation helpers', () => {
  it('scales the longest edge down to the budget and keeps ratio', () => {
    expect(fitImageSize(3000, 2000, 1280)).toEqual({ width: 1280, height: 853 });
    expect(fitImageSize(800, 600, 1280)).toEqual({ width: 800, height: 600 });
    expect(fitImageSize(1000, 4000, 1280)).toEqual({ width: 320, height: 1280 });
  });

  it('accepts only common raster types', () => {
    expect(isSupportedImageType('image/png')).toBe(true);
    expect(isSupportedImageType('image/jpeg')).toBe(true);
    expect(isSupportedImageType('application/pdf')).toBe(false);
    expect(isSupportedImageType('image/svg+xml')).toBe(false);
  });

  it('keeps image limits in AI_BUDGETS', () => {
    expect(AI_BUDGETS.maxImagesPerMessage).toBe(3);
    expect(AI_BUDGETS.imageMaxEdge).toBe(1280);
  });
});

describe('context with images', () => {
  it('does not treat an image message as small talk', () => {
    const messages = buildContextMessages({ lastUserMessage: '你好', hasImages: true });
    expect(messages[0].content).not.toContain('本轮没有提供任何工具');
    expect(messages[2].content).not.toContain('寒暄');
  });

  it('still treats plain greetings as small talk', () => {
    expect(isSmallTalk('你好')).toBe(true);
    const messages = buildContextMessages({ lastUserMessage: '你好' });
    expect(messages[0].content).toContain('本轮没有提供任何工具');
  });
});
