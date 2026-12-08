import { describe, expect, it } from 'vitest';
import { MAX_RANGE_DAYS, fillSeries, hideSmallGroups, resolveRange, toCsv } from '../services/reportService.js';

describe('resolveRange', () => {
  it('defaults to the last 30 days and accepts explicit ranges', () => {
    expect(resolveRange({}, '2026-03-30')).toEqual({ from: '2026-03-01', to: '2026-03-30' });
    expect(resolveRange({ from: '2026-03-01', to: '2026-03-10' }, '2026-03-30')).toEqual({ from: '2026-03-01', to: '2026-03-10' });
    expect(resolveRange({ to: '2026-03-10' }, '2026-03-30')).toEqual({ from: '2026-02-09', to: '2026-03-10' });
  });
  it('rejects backwards or too-long ranges', () => {
    expect(() => resolveRange({ from: '2026-03-10', to: '2026-03-01' }, '2026-03-30')).toThrow(/must not be after/);
    expect(() => resolveRange({ from: '2026-01-01', to: '2026-04-02' }, '2026-04-30')).not.toThrow(); // exactly 92 days
    expect(() => resolveRange({ from: '2026-01-01', to: '2026-04-03' }, '2026-04-30')).toThrow(/at most 92/);
    expect(MAX_RANGE_DAYS).toBe(92);
  });
});

describe('hideSmallGroups', () => {
  it('drops anything used by fewer than 3 people', () => {
    expect(hideSmallGroups([{ name: 'a', users: 5 }, { name: 'b', users: 2 }, { name: 'c', users: 3 }]).map((i) => i.name)).toEqual(['a', 'c']);
    expect(hideSmallGroups([])).toEqual([]);
  });
});

describe('fillSeries', () => {
  it('returns one row per day with 0 for days without events', () => {
    expect(fillSeries([{ _id: '2026-03-02', registrations: 2 }], '2026-03-01', '2026-03-03', ['registrations', 'activeUsers'])).toEqual([
      { date: '2026-03-01', registrations: 0, activeUsers: 0 }, { date: '2026-03-02', registrations: 2, activeUsers: 0 }, { date: '2026-03-03', registrations: 0, activeUsers: 0 },
    ]);
  });
});

describe('toCsv', () => {
  const cols = [{ key: 'name', label: 'Name' }, { key: 'count', label: 'Count' }];
  const line = (name, count = 1) => toCsv(cols, [{ name, count }]).split('\r\n')[1];

  it('writes a header and rows, escaping quotes, commas and newlines', () => {
    expect(toCsv(cols, [{ name: 'Roti', count: 5 }])).toBe('Name,Count\r\nRoti,5\r\n');
    expect(line('Dal, "tadka"')).toBe('"Dal, ""tadka""",1');
    expect(toCsv(cols, [{ name: 'a\nb', count: 1 }])).toBe('Name,Count\r\n"a\nb",1\r\n');
  });

  it('stops spreadsheet formula injection but leaves real numbers alone', () => {
    expect(line('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")",1`);
    expect(line('+1+1')).toBe("'+1+1,1");
    expect(line('@SUM(A1)')).toBe("'@SUM(A1),1");
    expect(line('-2+3')).toBe("'-2+3,1");
    expect(line('x', -5)).toBe('x,-5');
    expect(toCsv(cols, [{ name: null, count: undefined }]).split('\r\n')[1]).toBe(',');
  });
});
