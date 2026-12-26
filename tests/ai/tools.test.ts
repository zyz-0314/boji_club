import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { executeTool, readOnlyTools, setToolActivitySource } from '../../src/core/ai/tools';
import { fixtureActivities, fixtureRunning } from '../fixtures/activities';

beforeEach(() => setToolActivitySource(() => fixtureActivities));
afterEach(() => setToolActivitySource(() => []));

describe('read-only tools', () => {
  it('exposes the tool set described in the spec', () => {
    expect(readOnlyTools.map((tool) => tool.name)).toEqual([
      'get_athlete_profile',
      'query_activities',
      'get_activity',
      'get_stats',
      'list_races',
      'get_plan',
      'get_plan_completion',
    ]);
  });

  it('query_activities honours limit and sorts newest first', async () => {
    const rows = JSON.parse(await executeTool('query_activities', { limit: 5 })) as {
      date: string;
    }[];
    expect(rows.length).toBeLessThanOrEqual(5);
    expect(rows.length).toBeGreaterThan(0);
    const dates = rows.map((row) => row.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it('filters by kind and sport', async () => {
    const races = JSON.parse(await executeTool('query_activities', { kind: 'race' })) as {
      kind: string;
    }[];
    expect(races.length).toBeGreaterThan(0);
    expect(races.every((row) => row.kind === 'race')).toBe(true);
  });

  it('get_activity returns notes and splits for a known activity', async () => {
    const target = fixtureRunning;
    expect(target).toBeDefined();
    const detail = JSON.parse(await executeTool('get_activity', { id: target!.id })) as {
      id: string;
      notes?: string;
    };
    expect(detail.id).toBe(target!.id);
    expect(detail.notes).toBe(target!.notes?.slice(0, 2000));
  });

  it('get_stats aggregates into weeks with load and intensity shares', async () => {
    const from = '2000-01-01';
    const to = '2100-01-01';
    const buckets = JSON.parse(await executeTool('get_stats', { from, to })) as {
      period: string;
      sessions: number;
      load: number;
      intensityPct: { easy: number; moderate: number; hard: number };
    }[];
    expect(buckets.length).toBeGreaterThan(0);
    for (const bucket of buckets) {
      expect(bucket.period).toMatch(/^\d{4}-W\d{2}$/);
      expect(bucket.sessions).toBeGreaterThan(0);
      const shares = bucket.intensityPct;
      const sum = shares.easy + shares.moderate + shares.hard;
      // Activities without RPE or HR zones carry no intensity estimate; skip those buckets.
      if (sum > 0) {
        expect(sum).toBeGreaterThanOrEqual(99);
        expect(sum).toBeLessThanOrEqual(101);
      }
    }
  });

  it('get_plan_completion reports a completion rate', async () => {
    const result = JSON.parse(await executeTool('get_plan_completion', {})) as {
      total: number;
      completionRate: number;
      sessions: unknown[];
    };
    expect(result.total).toBeGreaterThan(0);
    expect(result.completionRate).toBeGreaterThanOrEqual(0);
    expect(result.completionRate).toBeLessThanOrEqual(100);
    expect(result.sessions.length).toBeLessThanOrEqual(30);
  });

  it('returns a structured error for unknown tools', async () => {
    const result = JSON.parse(await executeTool('drop_tables', {})) as { error: string };
    expect(result.error).toContain('unknown tool');
  });
});
