import { describe, expect, it } from 'vitest';
import { getNewYear, getSeason, getSeasonOverride } from './season';

const day = (year: number, month: number, date: number) => new Date(year, month - 1, date, 12);

describe('getSeason', () => {
  it.each([
    [day(2026, 11, 30), null],
    [day(2026, 12, 1), 'christmas'],
    [day(2026, 12, 16), 'christmas'],
    [day(2026, 12, 30), 'christmas'],
    [day(2026, 12, 31), 'newyear'],
    [day(2027, 1, 1), 'newyear'],
    [day(2027, 1, 7), 'newyear'],
    [day(2027, 1, 8), null],
    [day(2027, 6, 15), null],
  ])('%s → %s', (date, expected) => {
    expect(getSeason(date)).toBe(expected);
  });
});

describe('getNewYear', () => {
  it('welcomes the coming year on Dec 31', () => {
    expect(getNewYear(day(2026, 12, 31))).toBe(2027);
  });

  it('keeps the current year in January', () => {
    expect(getNewYear(day(2027, 1, 1))).toBe(2027);
  });
});

describe('getSeasonOverride', () => {
  it('reads the season query param in dev', () => {
    expect(getSeasonOverride('?season=newyear', true)).toBe('newyear');
    expect(getSeasonOverride('?season=christmas', true)).toBe('christmas');
    expect(getSeasonOverride('?season=none', true)).toBeNull();
    expect(getSeasonOverride('?season=bogus', true)).toBeUndefined();
  });

  it('is ignored in production builds', () => {
    expect(getSeasonOverride('?season=newyear', false)).toBeUndefined();
  });
});
