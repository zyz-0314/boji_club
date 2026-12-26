import { describe, expect, it } from 'vitest';
import en from '../../src/core/i18n/en.json';
import zh from '../../src/core/i18n/zh.json';

function flatten(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof child === 'object' && child !== null && !Array.isArray(child)
      ? flatten(child, path)
      : [path];
  });
}

function emptyValues(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof child === 'object' && child !== null && !Array.isArray(child)) {
      return emptyValues(child, path);
    }
    return child === '' ? [path] : [];
  });
}

describe('i18n', () => {
  it('has identical keys in zh and en', () => {
    expect(flatten(en).sort()).toEqual(flatten(zh).sort());
  });

  it('has no empty translation values', () => {
    expect(emptyValues(en)).toEqual([]);
    expect(emptyValues(zh)).toEqual([]);
  });
});
