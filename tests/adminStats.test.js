import { describe, expect, it } from 'vitest';
import { countDistinctUsers, fillDailyCounts } from '../services/adminStats.js';

describe('fillDailyCounts', () => {
  it('returns every day in the range, with 0 for days that had no events', () => {
    expect(fillDailyCounts([{ _id: '2026-03-02', count: 3 }, { _id: '2026-03-04', count: 1 }], '2026-03-01', '2026-03-05')).toEqual([
      { date: '2026-03-01', count: 0 }, { date: '2026-03-02', count: 3 }, { date: '2026-03-03', count: 0 }, { date: '2026-03-04', count: 1 }, { date: '2026-03-05', count: 0 },
    ]);
  });

  it('works across month ends and with no rows at all', () => {
    expect(fillDailyCounts([], '2026-02-27', '2026-03-01').map((d) => d.date)).toEqual(['2026-02-27', '2026-02-28', '2026-03-01']);
    expect(fillDailyCounts([], '2026-03-01', '2026-03-01')).toEqual([{ date: '2026-03-01', count: 0 }]);
  });

  it('ignores rows outside the range', () => {
    expect(fillDailyCounts([{ _id: '2026-01-01', count: 9 }], '2026-03-01', '2026-03-02').every((d) => d.count === 0)).toBe(true);
  });
});

describe('countDistinctUsers', () => {
  it('counts a user once even if they logged several kinds of things', () => {
    expect(countDistinctUsers(['a', 'b'], ['b', 'c'], ['a'], [])).toBe(3);
    expect(countDistinctUsers([], [])).toBe(0);
  });
  it('treats ObjectId-like values and strings as the same user', () => {
    const id = { toString: () => 'abc' };
    expect(countDistinctUsers([id], ['abc'])).toBe(1);
  });
});
