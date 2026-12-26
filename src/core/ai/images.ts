import { v4 as uuidv4 } from 'uuid';
import { AI_BUDGETS } from './budgets';
import type { ChatImage } from './providers/types';

export const MAX_CHAT_IMAGES = AI_BUDGETS.maxImagesPerMessage;

const SUPPORTED_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
]);
const EXTENSION_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
};
const JPEG_QUALITY = 0.82;

export type ImageErrorCode = 'unsupported' | 'tooLarge' | 'decode';
export type ImagePrepResult = { ok: true; image: ChatImage } | { ok: false; code: ImageErrorCode };

export function isSupportedImageType(type: string): boolean {
  return SUPPORTED_TYPES.has(type.toLowerCase());
}

function fileType(file: File): string {
  if (file.type) return file.type.toLowerCase();
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  return EXTENSION_TYPES[ext] ?? '';
}

/** 等比缩放到最长边不超过 maxEdge。 */
export function fitImageSize(
  width: number,
  height: number,
  maxEdge = AI_BUDGETS.imageMaxEdge,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image decode failed'));
    img.src = url;
  });
}

async function decode(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height };
    } catch {
      // Fall back to <img> for formats createImageBitmap rejects.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(url);
    return { source: img, width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * 把用户选择的图片压缩为最长边 ≤ 1280 的 JPEG base64，
 * 控制本地存储与请求体积；透明背景填白。
 */
export async function prepareChatImage(file: File): Promise<ImagePrepResult> {
  if (!isSupportedImageType(fileType(file))) return { ok: false, code: 'unsupported' };
  if (file.size > AI_BUDGETS.imageMaxFileBytes) return { ok: false, code: 'tooLarge' };

  let decoded: { source: CanvasImageSource; width: number; height: number };
  try {
    decoded = await decode(file);
  } catch {
    return { ok: false, code: 'decode' };
  }
  if (!decoded.width || !decoded.height) return { ok: false, code: 'decode' };

  const { width, height } = fitImageSize(decoded.width, decoded.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { ok: false, code: 'decode' };
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(decoded.source, 0, 0, width, height);
  if (typeof ImageBitmap !== 'undefined' && decoded.source instanceof ImageBitmap) {
    decoded.source.close();
  }

  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return { ok: false, code: 'decode' };
  return {
    ok: true,
    image: {
      id: uuidv4(),
      mediaType: 'image/jpeg',
      data: dataUrl.slice(comma + 1),
      name: file.name ? file.name.slice(0, 80) : undefined,
    },
  };
}
