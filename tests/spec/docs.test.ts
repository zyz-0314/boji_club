import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN_RACE_TYPES } from '../../src/core/models/raceTypes';

function doc(path: string): string {
  return readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
}

describe('docs stay in sync with code', () => {
  const activityModel = doc('docs/02-data/activity-model.md');

  it('documents every built-in running and football race type', () => {
    const keys = BUILTIN_RACE_TYPES.filter(
      (type) => type.sport === 'running' || type.sport === 'football',
    ).map((type) => type.key);
    for (const key of keys) {
      expect(activityModel).toContain(key);
    }
  });

  it('no longer mentions removed sports or features', () => {
    expect(activityModel.toLowerCase()).not.toContain('swimming');
    expect(doc('docs/00-overview.md')).not.toContain('对话录入');
  });

  it('documents the reserved hiking sport', () => {
    expect(activityModel).toContain('hiking');
    expect(doc('docs/00-overview.md')).toContain('徒步');
  });
});
