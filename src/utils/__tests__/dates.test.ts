import { ageOn, daysFromToday, formatDisplayDate, formatDisplayTimestamp, oneYearFrom, parseIsoDate, toIsoDate } from '@/utils/dates';

describe('dates', () => {
  it('parses strict YYYY-MM-DD', () => {
    expect(parseIsoDate('2027-11-24')).toEqual({ year: 2027, month: 11, day: 24 });
    expect(parseIsoDate(' 2028-02-29 ')).toEqual({ year: 2028, month: 2, day: 29 });
    for (const bad of ['2027-02-29', '2027-13-01', '2027-1-01', '11/24/2027', '2027-11-24T00:00', '', '1899-01-01']) {
      expect(parseIsoDate(bad)).toBeNull();
    }
  });

  it('formats deterministically as "Mon DD, YYYY" (AC21)', () => {
    expect(formatDisplayDate('2027-11-24')).toBe('Nov 24, 2027');
    expect(formatDisplayDate('2026-12-05')).toBe('Dec 05, 2026');
    expect(formatDisplayDate('nope')).toBeNull();
  });

  it('formats local dates and timestamps', () => {
    expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(formatDisplayTimestamp(new Date(2026, 10, 3, 9).toISOString())).toBe('Nov 03, 2026');
    expect(formatDisplayTimestamp('garbage')).toBeNull();
  });

  it('counts calendar days across DST and year ends', () => {
    expect(daysFromToday('2027-01-01', new Date(2026, 11, 31, 23, 59))).toBe(1);
    expect(daysFromToday('2026-11-24', new Date(2026, 10, 25))).toBe(-1);
    expect(daysFromToday('bad', new Date())).toBeNull();
  });

  it('oneYearFrom: same local date next year; Feb 29 -> Feb 28', () => {
    expect(oneYearFrom(new Date(2026, 10, 25))).toBe('2027-11-25');
    expect(oneYearFrom(new Date(2028, 1, 29))).toBe('2029-02-28');
  });

  it('ageOn: whole years, birthday-aware; null for bad or future dates', () => {
    const today = new Date(2026, 10, 25);
    expect(ageOn('1980-11-25', today)).toBe(46);
    expect(ageOn('1980-11-26', today)).toBe(45);
    expect(ageOn('2030-01-01', today)).toBeNull();
    expect(ageOn('bad', today)).toBeNull();
  });
});
