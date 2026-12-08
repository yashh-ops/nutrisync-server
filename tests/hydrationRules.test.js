import { describe, expect, it } from 'vitest';
import { DEFAULT_TARGET_ML, MAX_TARGET_HISTORY, describeProgress, targetOn, withTarget } from '../services/hydrationService.js';

describe('targetOn', () => {
  it('uses the default until the user sets a target, and says so', () => {
    expect(targetOn([], '2026-03-10')).toEqual({ ml: DEFAULT_TARGET_ML, effectiveFrom: null, isDefault: true });
  });

  it('uses the latest target on or before the date, so old days keep their old target', () => {
    const targets = [{ effectiveFrom: '2026-01-01', ml: 2000 }, { effectiveFrom: '2026-03-01', ml: 3000 }];
    expect(targetOn(targets, '2026-02-15')).toMatchObject({ ml: 2000, isDefault: false });
    expect(targetOn(targets, '2026-03-01')).toMatchObject({ ml: 3000, effectiveFrom: '2026-03-01' });
    expect(targetOn(targets, '2026-12-31').ml).toBe(3000);
    expect(targetOn(targets, '2025-12-31').isDefault).toBe(true); // before the first target: default, not invented
  });
});

describe('withTarget', () => {
  it('adds a target without changing earlier ones, and replaces one for the same day', () => {
    const first = withTarget([], '2026-03-01', 2500);
    const second = withTarget(first, '2026-03-10', 3000);
    expect(second).toEqual([{ effectiveFrom: '2026-03-01', ml: 2500 }, { effectiveFrom: '2026-03-10', ml: 3000 }]);
    expect(withTarget(second, '2026-03-10', 2800).at(-1)).toEqual({ effectiveFrom: '2026-03-10', ml: 2800 });
    expect(first).toHaveLength(1); // the input is not modified
  });

  it('keeps the list sorted and bounded', () => {
    expect(withTarget([{ effectiveFrom: '2026-05-01', ml: 2000 }], '2026-01-01', 2500).map((t) => t.effectiveFrom)).toEqual(['2026-01-01', '2026-05-01']);
    let list = [];
    for (let i = 0; i < MAX_TARGET_HISTORY + 5; i += 1) list = withTarget(list, new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10), 2000);
    expect(list).toHaveLength(MAX_TARGET_HISTORY);
  });
});

describe('describeProgress', () => {
  it('gives remaining and an uncapped percent', () => {
    expect(describeProgress(1250, 2000)).toEqual({ remainingMl: 750, percent: 63 });
    expect(describeProgress(2500, 2000)).toEqual({ remainingMl: -500, percent: 125 });
    expect(describeProgress(0, 2000)).toEqual({ remainingMl: 2000, percent: 0 });
  });
});
