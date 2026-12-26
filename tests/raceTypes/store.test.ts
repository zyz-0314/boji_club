import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  hasRaceTypeOrderCustomization,
  raceTypeOptionsFor,
  recordRaceTypeSelection,
  resetRaceTypeOrder,
  saveRaceTypeOrder,
} from '../../src/core/raceTypes/store';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage());
});

describe('race type order store', () => {
  it('defaults to the built-in order', () => {
    const keys = raceTypeOptionsFor('running').map((option) => option.key);
    expect(keys.slice(0, 2)).toEqual(['track_800m', 'track_1500m']);
    expect(hasRaceTypeOrderCustomization()).toBe(false);
  });

  it('moves used types forward by count then recency', () => {
    recordRaceTypeSelection('running', 'road_10k', '2026-12-01T10:00:00.000Z');
    recordRaceTypeSelection('running', 'half_marathon', '2026-12-02T10:00:00.000Z');
    recordRaceTypeSelection('running', 'half_marathon', '2026-12-03T10:00:00.000Z');
    const keys = raceTypeOptionsFor('running').map((option) => option.key);
    expect(keys.slice(0, 2)).toEqual(['half_marathon', 'road_10k']);
    expect(raceTypeOptionsFor('running')[0].useCount).toBe(2);
  });

  it('persists a manual order that overrides usage', () => {
    recordRaceTypeSelection('running', 'marathon');
    const keys = raceTypeOptionsFor('running').map((option) => option.key);
    saveRaceTypeOrder('running', [...keys].reverse());
    const reordered = raceTypeOptionsFor('running').map((option) => option.key);
    expect(reordered[0]).toBe('other');
    expect(reordered[reordered.length - 1]).toBe('marathon');
    expect(hasRaceTypeOrderCustomization()).toBe(true);
  });

  it('keeps manual order per sport', () => {
    const runningKeys = raceTypeOptionsFor('running').map((option) => option.key);
    saveRaceTypeOrder('running', [...runningKeys].reverse());
    const football = raceTypeOptionsFor('football').map((option) => option.key);
    expect(football.slice(0, 2)).toEqual(['football_5v5', 'football_9v9']);
  });

  it('reset clears manual order and usage stats', () => {
    recordRaceTypeSelection('running', 'marathon');
    saveRaceTypeOrder('running', ['marathon']);
    resetRaceTypeOrder();
    const options = raceTypeOptionsFor('running');
    expect(options[0].key).toBe('track_800m');
    expect(options.every((option) => option.useCount === 0)).toBe(true);
    expect(hasRaceTypeOrderCustomization()).toBe(false);
  });
});
