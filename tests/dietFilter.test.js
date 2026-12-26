import { describe, expect, it } from 'vitest';
import { dietFilter } from '../utils/dietFilter.js';

describe('dietFilter', () => {
  it('returns nothing when no diet is chosen', () => {
    expect(dietFilter(undefined)).toBeUndefined();
    expect(dietFilter([])).toBeUndefined();
  });
  it('requires every listed tag', () => {
    expect(dietFilter(['vegetarian', 'gluten_free'])).toEqual({ $all: ['vegetarian', 'gluten_free'] });
  });
  it('treats non-vegetarian as meat or fish, i.e. not tagged eggetarian', () => {
    expect(dietFilter(['non_vegetarian'])).toEqual({ $nin: ['eggetarian'] });
  });
});
